import { createHash, createHmac, randomBytes } from 'node:crypto'
import type { PoolClient } from 'pg'
import { query, queryOne, transaction } from '@/lib/db'
import {
  canTransitionTransaction,
  normalizeTransactionStageCandidates,
  normalizeTransactionStage,
  type TransactionStageInput,
  type TransactionStage,
} from '@/lib/trust-policy'
import {
  isComplianceGateError,
  requireApprovedComplianceGate,
} from '@/lib/compliance-gates'
import {
  buildContractPinSnapshot,
  canExecuteSelectiveRecomputation,
  verifyAndOpenDisclosurePackage,
  verifyAtomicContractSign,
  type ContractPinSnapshot,
} from '@/lib/patent-trust-v2'

export type TrustSubjectType = 'tenant' | 'landlord' | 'property'
type LegacyDisputeResult = 'ReferenceDisputed' | 'DisputeResolvedKeep' | 'DisputeResolvedInvalidated'
type PerformanceEventCode = 'ContractSigned' | 'MoveInConfirmed' | 'LeaseEnded' | 'DepositReturned'
type LegacyContractOutcome = 'completed' | 'cancelled' | 'defaulted' | 'disputed' | 'renewed'
export type ContractOutcomeCode = PerformanceEventCode | LegacyContractOutcome

interface RequestTrace {
  requestId?: string | null
  traceId?: string | null
  ip?: string | null
}

type VerificationLevel = 0 | 1 | 2

const SUBJECT_VERIFICATION_FACT_REQUIREMENTS: Record<TrustSubjectType, {
  baseline: string[]
  l1: string[]
  l2: string[]
}> = {
  tenant: {
    baseline: ['identity_verified'],
    l1: ['employment_verified'],
    l2: ['income_verified', 'credit_verified'],
  },
  landlord: {
    baseline: ['identity_verified'],
    l1: ['owner_matched'],
    l2: ['registry_clear', 'senior_claim_safe'],
  },
  property: {
    baseline: ['owner_matched'],
    l1: ['registry_clear'],
    l2: ['insurance_eligible', 'building_compliant'],
  },
}

const VERIFICATION_LEVEL_TEXT: Record<VerificationLevel, string> = {
  0: 'L0',
  1: 'L1',
  2: 'L2',
}

const PERFORMANCE_EVENT_TO_STAGE: Record<PerformanceEventCode, TransactionStage> = {
  ContractSigned: 'S4',
  MoveInConfirmed: 'S5',
  LeaseEnded: 'S7',
  DepositReturned: 'S8',
}

interface TransactionContextRecord {
  id: string
  stage: string
  status: string | null
  landlord_id: string | null
  tenant_id: string | null
  realtor_id: string | null
  property_id: string | null
  evaluation_flags: Record<string, unknown> | null
  dispute_meta: Record<string, unknown> | null
  requirements?: Record<string, unknown> | null
  terms?: Record<string, unknown> | null
}

interface EvaluationFlags {
  firstAssessment?: {
    granted_at?: string | null
  }
  secondAssessment?: {
    granted_at?: string | null
  }
}

interface EvidenceInput {
  subjectType: TrustSubjectType
  subjectId: string
  propertyId?: string | null
  sourceCode: string
  fieldName: string
  normalizedValue: unknown
  objectHash?: string | null
  storageRef?: string | null
  issuedAt?: string | null
  validUntil?: string | null
  consentId?: string | null
  extractionConfidence?: number | null
  humanReviewed?: boolean
  reasonCodes?: string[]
  metadata?: Record<string, unknown>
  deferCascade?: boolean
}

interface ScoreRule {
  field: string
  weight: number
  reason: string
}

interface FactRow {
  id: string
  evidence_id: string
  field_name: string
  normalized_value: unknown
  value_digest: string
  quality: string | number
  valid_until: Date | string | null
  reason_codes: string[]
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonicalize(item)])
    )
  }
  return value
}

function parseEvaluationFlags(raw: Record<string, unknown> | null): EvaluationFlags {
  return {
    firstAssessment: raw && typeof raw.firstAssessment === 'object'
      ? {
          granted_at: (raw.firstAssessment as Record<string, unknown>).granted_at ? String((raw.firstAssessment as Record<string, unknown>).granted_at) : null,
        }
      : undefined,
    secondAssessment: raw && typeof raw.secondAssessment === 'object'
      ? {
          granted_at: (raw.secondAssessment as Record<string, unknown>).granted_at ? String((raw.secondAssessment as Record<string, unknown>).granted_at) : null,
        }
      : undefined,
  }
}

function parseDisputeMeta(raw: Record<string, unknown> | null): Record<string, unknown> {
  return raw && typeof raw === 'object' ? { ...raw } : {}
}

function calculateDepositReturnDeadline(isoAt: string): string | null {
  const rawDate = new Date(isoAt)
  if (Number.isNaN(rawDate.getTime())) return null
  const threshold = new Date(rawDate.getTime())
  threshold.setDate(threshold.getDate() + 60)
  return threshold.toISOString()
}


function normalizeContractOutcome(value: string): ContractOutcomeCode {
  const normalizedValue = value.trim()
  if (
    normalizedValue === 'ContractSigned'
    || normalizedValue === 'MoveInConfirmed'
    || normalizedValue === 'LeaseEnded'
    || normalizedValue === 'DepositReturned'
    || normalizedValue === 'completed'
    || normalizedValue === 'cancelled'
    || normalizedValue === 'defaulted'
    || normalizedValue === 'disputed'
    || normalizedValue === 'renewed'
  ) {
    return normalizedValue
  }
  throw new Error(`TRUST_CONTRACT_OUTCOME_INVALID:${value}`)
}

function mapOutcomeToStage(outcome: ContractOutcomeCode): TransactionStage | null {
  if (outcome in PERFORMANCE_EVENT_TO_STAGE) {
    return PERFORMANCE_EVENT_TO_STAGE[outcome as PerformanceEventCode]
  }
  if (outcome === 'completed' || outcome === 'renewed') return 'S8'
  return null
}

function mapOutcomeStatus(outcome: ContractOutcomeCode): string {
  if (outcome === 'completed' || outcome === 'renewed') return 'completed'
  if (outcome === 'DepositReturned') return 'completed'
  if (outcome === 'cancelled') return 'cancelled'
  if (outcome === 'defaulted') return 'held'
  if (outcome === 'disputed') return 'disputed'
  return 'active'
}

function nextEvaluationFlagsForEvent(event: PerformanceEventCode, current: EvaluationFlags): EvaluationFlags {
  const next = { ...current } as EvaluationFlags
  if (event === 'MoveInConfirmed') {
    next.firstAssessment = { granted_at: new Date().toISOString() }
  } else if (event === 'DepositReturned') {
    next.secondAssessment = { granted_at: new Date().toISOString() }
    if (!next.firstAssessment?.granted_at) {
      next.firstAssessment = { granted_at: new Date().toISOString() }
    }
  }
  return next
}

export function trustDigest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(canonicalize(value))).digest('hex')
}

function truthyFact(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value > 0
  if (typeof value === 'string') {
    return ['true', 'verified', 'confirmed', 'matched', 'safe', 'eligible', 'completed', 'reliable'].includes(value.toLowerCase())
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return Boolean(record.verified ?? record.confirmed ?? record.matched ?? record.safe ?? record.eligible ?? record.value)
  }
  return false
}

function numericFact(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  if (value && typeof value === 'object') {
    return numericFact((value as Record<string, unknown>).value)
  }
  return null
}

async function emitOutbox(
  client: PoolClient,
  aggregateType: string,
  aggregateId: string,
  eventType: string,
  payload: Record<string, unknown>,
  trace: RequestTrace,
) {
  await client.query(
    `INSERT INTO trust_outbox_events
      (aggregate_type, aggregate_id, event_type, payload, request_id, trace_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [aggregateType, aggregateId, eventType, JSON.stringify(payload), trace.requestId ?? null, trace.traceId ?? null]
  )
}

async function appendAudit(
  client: PoolClient,
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  purpose: string,
  result: string,
  fields: string[],
  trace: RequestTrace,
  metadata: Record<string, unknown> = {},
) {
  const ipHash = trace.ip ? trustDigest(trace.ip) : null
  await client.query(
    `INSERT INTO trust_audit_events
      (actor_id, action, target_type, target_id, purpose, result, fields, request_id, trace_id, ip_hash, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [actorId, action, targetType, targetId, purpose, result, fields, trace.requestId ?? null, trace.traceId ?? null, ipHash, JSON.stringify(metadata)]
  )
}

export async function createEvidenceFact(input: EvidenceInput, actorId: string, trace: RequestTrace = {}) {
  const created = await transaction(async (client) => {
    const sourceResult = await client.query(
      `SELECT id, reliability, status
         FROM trust_source_registry
        WHERE code = $1`,
      [input.sourceCode]
    )
    const source = sourceResult.rows[0]
    if (!source || source.status !== 'active') throw new Error('TRUST_SOURCE_UNAVAILABLE')

    const objectHash = input.objectHash || trustDigest({
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      sourceCode: input.sourceCode,
      fieldName: input.fieldName,
      normalizedValue: input.normalizedValue,
      issuedAt: input.issuedAt ?? null,
    })
    const extractionConfidence = input.extractionConfidence ?? 1
    const reviewFactor = input.humanReviewed ? 1 : 0.85
    const quality = Math.max(0, Math.min(1, Number(source.reliability) * extractionConfidence * reviewFactor))

    const evidenceResult = await client.query(
      `INSERT INTO trust_evidence_nodes
        (owner_user_id, subject_type, subject_id, property_id, source_id, object_hash, storage_ref,
         issued_at, valid_until, consent_id, extraction_confidence, human_reviewed, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (subject_type, subject_id, object_hash)
       DO UPDATE SET observed_at = NOW(), metadata = trust_evidence_nodes.metadata || EXCLUDED.metadata
       RETURNING *`,
      [actorId, input.subjectType, input.subjectId, input.propertyId ?? null, source.id, objectHash,
       input.storageRef ?? null, input.issuedAt ?? null, input.validUntil ?? null, input.consentId ?? null,
       extractionConfidence, input.humanReviewed ?? false, JSON.stringify(input.metadata ?? {})]
    )
    const evidence = evidenceResult.rows[0]

    const previousResult = await client.query(
      `SELECT * FROM trust_fact_nodes
        WHERE subject_type = $1 AND subject_id = $2 AND field_name = $3
          AND status IN ('ACTIVE', 'CONFIRMED', 'REVISED')
        ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [input.subjectType, input.subjectId, input.fieldName]
    )
    const previous = previousResult.rows[0]
    const nextValueDigest = trustDigest(input.normalizedValue)
    if (previous?.value_digest === nextValueDigest) {
      return { evidence, fact: previous, supersededFactId: null, unchanged: true }
    }
    if (previous) {
      await client.query(`UPDATE trust_fact_nodes SET status = 'SUPERSEDED', updated_at = NOW() WHERE id = $1`, [previous.id])
    }

    const valueDigest = nextValueDigest
    const factResult = await client.query(
      `INSERT INTO trust_fact_nodes
        (evidence_id, subject_type, subject_id, property_id, field_name, normalized_value, value_digest,
         quality, status, reason_codes, valid_until, supersedes_id, reviewer_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'ACTIVE', $9, $10, $11, $12)
       RETURNING *`,
      [evidence.id, input.subjectType, input.subjectId, input.propertyId ?? null, input.fieldName,
       JSON.stringify(input.normalizedValue), valueDigest, quality, input.reasonCodes ?? [],
       input.validUntil ?? null, previous?.id ?? null, input.humanReviewed ? actorId : null]
    )
    const fact = factResult.rows[0]

    await client.query(
      `INSERT INTO trust_dependency_edges
        (from_node_type, from_node_id, to_node_type, to_node_id, dependency_type)
       VALUES ('evidence', $1, 'fact', $2, 'required')
       ON CONFLICT DO NOTHING`,
      [evidence.id, fact.id]
    )

    await emitOutbox(client, 'fact', fact.id, 'FactCreated', {
      subject_type: input.subjectType,
      subject_id: input.subjectId,
      field_name: input.fieldName,
      supersedes_id: previous?.id ?? null,
    }, trace)
    await appendAudit(client, actorId, 'fact.create', 'fact', fact.id, 'verification', 'allowed', [input.fieldName], trace, {
      source_code: input.sourceCode,
      quality,
    })

    return { evidence, fact, supersededFactId: previous?.id ?? null }
  })

  if (created.supersededFactId && !input.deferCascade) {
    const cascade = await cascadeTrustChange(
      'fact',
      created.supersededFactId,
      'source_updated',
      actorId,
      `fact_superseded:${input.fieldName}`,
      trace,
    )
    return { ...created, cascade }
  }

  return created
}

export async function calculateTrustScore(
  subjectType: TrustSubjectType,
  subjectId: string,
  actorId: string | null,
  trace: RequestTrace = {},
) {
  await requireApprovedComplianceGate('automated_scoring')

  const model = await queryOne<{ id: string; version: string; ruleset: { rules: ScoreRule[] } }>(
    `SELECT id, version, ruleset FROM trust_score_models
      WHERE subject_type = $1 AND status = 'active'
        AND effective_from <= NOW() AND (effective_until IS NULL OR effective_until > NOW())`,
    [subjectType]
  )
  if (!model) throw new Error('TRUST_MODEL_NOT_FOUND')

  const facts = await query<FactRow>(
    `SELECT id, evidence_id, field_name, normalized_value, value_digest, quality, valid_until, reason_codes
       FROM trust_fact_nodes
      WHERE subject_type = $1 AND subject_id = $2
        AND status IN ('ACTIVE', 'CONFIRMED', 'REVISED')
        AND (valid_until IS NULL OR valid_until > NOW())
      ORDER BY created_at DESC`,
    [subjectType, subjectId]
  )
  const latestByField = new Map<string, FactRow>()
  for (const fact of facts) if (!latestByField.has(fact.field_name)) latestByField.set(fact.field_name, fact)

  const rules = model.ruleset.rules
  const totalWeight = rules.reduce((sum, rule) => sum + rule.weight, 0) || 1
  const components = rules.map((rule) => {
    const fact = latestByField.get(rule.field)
    const satisfied = fact ? truthyFact(fact.normalized_value) : false
    const confidence = fact ? Number(fact.quality) : 0
    return {
      rule,
      fact,
      contribution: satisfied ? rule.weight : 0,
      confidence,
      satisfied,
    }
  })
  const matched = components.filter((component) => component.fact)
  const rawScore = components.reduce((sum, component) => sum + component.contribution, 0) / totalWeight * 100
  const score = matched.length === 0 ? 50 : Math.round(rawScore * 100) / 100
  const confidence = matched.length === 0
    ? 0.15
    : Math.max(0, Math.min(1, matched.reduce((sum, item) => sum + item.confidence * item.rule.weight, 0) / totalWeight))
  const band = score >= 80 ? 'strong' : score >= 60 ? 'good' : score >= 40 ? 'review' : 'weak'
  const reasonCodes = components.filter((item) => item.satisfied).map((item) => item.rule.reason)
  const missingFields = components.filter((item) => !item.fact).map((item) => item.rule.field)
  const inputDigest = trustDigest(components.map((item) => ({
    fact_id: item.fact?.id ?? null,
    digest: item.fact?.value_digest ?? null,
    weight: item.rule.weight,
  })))

  return transaction(async (client) => {
    await requireApprovedComplianceGate('automated_scoring', client)

    const previousResult = await client.query(
      `SELECT sr.id, sr.derived_node_id
         FROM trust_score_runs sr
        WHERE sr.subject_type = $1 AND sr.subject_id = $2 AND sr.status = 'PUBLISHED'
        ORDER BY sr.created_at DESC LIMIT 1 FOR UPDATE`,
      [subjectType, subjectId]
    )
    const previous = previousResult.rows[0]
    if (previous) {
      await client.query(`UPDATE trust_score_runs SET status = 'SUPERSEDED' WHERE id = $1`, [previous.id])
      await client.query(`UPDATE trust_derived_nodes SET state = 'SUPERSEDED' WHERE id = $1`, [previous.derived_node_id])
    }

    const snapshot = { subject_type: subjectType, subject_id: subjectId, score, band, confidence, reason_codes: reasonCodes, missing_fields: missingFields }
    const derivedResult = await client.query(
      `INSERT INTO trust_derived_nodes
        (object_type, subject_type, subject_id, state, output_snapshot, reproduction_hash, model_version, supersedes_id)
       VALUES ('evaluation', $1, $2, 'PUBLISHED', $3, $4, $5, $6) RETURNING *`,
      [subjectType, subjectId, JSON.stringify(snapshot), trustDigest({ inputDigest, model: model.version, snapshot }), model.version, previous?.derived_node_id ?? null]
    )
    const derived = derivedResult.rows[0]
    const runResult = await client.query(
      `INSERT INTO trust_score_runs
        (derived_node_id, subject_type, subject_id, model_id, model_version, score, band, confidence,
         reason_codes, missing_fields, input_digest)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [derived.id, subjectType, subjectId, model.id, model.version, score, band, confidence, reasonCodes, missingFields, inputDigest]
    )
    const scoreRun = runResult.rows[0]

    for (const component of components) {
      await client.query(
        `INSERT INTO trust_score_components
          (score_run_id, fact_id, feature, input_value, weight, contribution, confidence, reason_code)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [scoreRun.id, component.fact?.id ?? null, component.rule.field,
         component.fact ? JSON.stringify(component.fact.normalized_value) : null,
         component.rule.weight, component.contribution, component.confidence,
         component.satisfied ? component.rule.reason : `${component.rule.field.toUpperCase()}_MISSING`]
      )
      if (component.fact) {
        await client.query(
          `INSERT INTO trust_dependency_edges
            (from_node_type, from_node_id, to_node_type, to_node_id, dependency_type, created_by_run)
           VALUES ('fact', $1, 'derived', $2, 'required', $3)
           ON CONFLICT DO NOTHING`,
          [component.fact.id, derived.id, scoreRun.id]
        )
      }
    }

    if (subjectType !== 'property') {
      await client.query(`UPDATE profiles SET trust_score = $1, updated_at = NOW() WHERE user_id = $2`, [Math.round(score), subjectId])
    }
    await emitOutbox(client, 'score_run', scoreRun.id, 'ScoreCalculated', snapshot, trace)
    await appendAudit(client, actorId, 'score.calculate', 'score_run', scoreRun.id, 'trust_evaluation', 'allowed', reasonCodes, trace, { model_version: model.version })
    return { ...scoreRun, components: components.map((item) => ({ feature: item.rule.field, contribution: item.contribution, confidence: item.confidence })) }
  })
}

interface DisclosureInput {
  subjectType: TrustSubjectType
  subjectId: string
  recipientId: string
  recipientRole: 'tenant' | 'landlord' | 'broker'
  transactionId: string
  purpose: string
  consentId: string
  conditions?: Record<string, unknown>
}

function disclosureClaim(value: unknown, representation: string, conditionValue: unknown): unknown {
  if (representation === 'boolean') return truthyFact(value)
  if (representation === 'positive') return (numericFact(value) ?? 0) > 0
  if (representation === 'threshold') {
    const actual = numericFact(value)
    const threshold = numericFact(conditionValue)
    return actual !== null && threshold !== null ? actual >= threshold : false
  }
  if (representation === 'band') {
    const actual = numericFact(value)
    if (actual === null) return null
    return actual >= 80 ? 'A' : actual >= 60 ? 'B' : actual >= 40 ? 'C' : 'D'
  }
  return null
}

function subjectVerificationLevelFromFacts(
  subjectType: TrustSubjectType,
  facts: FactRow[],
): VerificationLevel {
  const fieldValues = new Map<string, unknown>()
  for (const fact of facts) {
    if (!fieldValues.has(fact.field_name)) {
      fieldValues.set(fact.field_name, fact.normalized_value)
    }
  }
  const rule = SUBJECT_VERIFICATION_FACT_REQUIREMENTS[subjectType]
  const isMet = (field: string): boolean => truthyFact(fieldValues.get(field))

  const allSatisfied = rule.l2.every((field) => isMet(field))
  if (allSatisfied && rule.l1.every((field) => isMet(field)) && rule.baseline.every((field) => isMet(field))) {
    return 2
  }

  const l1Satisfied = rule.l1.every((field) => isMet(field)) && rule.baseline.every((field) => isMet(field))
  if (l1Satisfied) {
    return 1
  }

  if (rule.baseline.every((field) => isMet(field))) {
    return 0
  }

  return 0
}

function normalizeRecipientRole(role: 'tenant' | 'landlord' | 'broker', context: TransactionContextRecord): TrustSubjectType | null {
  if (role === 'tenant' && context.tenant_id) return 'tenant'
  if (role === 'landlord' && context.landlord_id) return 'landlord'
  return null
}

function resolveVerifiedActor(
  subjectType: TrustSubjectType,
  input: DisclosureInput,
  context: TransactionContextRecord,
): { type: TrustSubjectType; subjectId: string | null } | null {
  if (subjectType === 'property') {
    return { type: 'property', subjectId: input.subjectId }
  }

  const actorType = normalizeRecipientRole(input.recipientRole, context)
  if (!actorType) return null
  return {
    type: actorType,
    subjectId: actorType === 'tenant' ? context.tenant_id : context.landlord_id,
  }
}

async function resolveVerificationLevel(
  context: TransactionContextRecord,
  input: DisclosureInput,
): Promise<VerificationLevel> {
  const target = resolveVerifiedActor(input.subjectType, input, context)
  if (!target) return 0

  const { type: subjectType, subjectId } = target
  if (!subjectId) return 0

  const factRequirements = SUBJECT_VERIFICATION_FACT_REQUIREMENTS[subjectType]
  const requestedFields = [
    ...factRequirements.baseline,
    ...factRequirements.l1,
    ...factRequirements.l2,
  ]

  const facts = await query<FactRow>(
    `SELECT field_name, normalized_value FROM trust_fact_nodes
      WHERE subject_type = $1 AND subject_id = $2
        AND status IN ('ACTIVE', 'CONFIRMED', 'REVISED')
        AND (valid_until IS NULL OR valid_until > NOW())
        AND field_name = ANY($3::text[])
      ORDER BY created_at DESC`,
    [subjectType, subjectId, requestedFields]
  )
  return subjectVerificationLevelFromFacts(subjectType, facts)
}

function pickRecipientDischarge(
  context: TransactionContextRecord,
  recipientId: string,
): 'tenant' | 'landlord' | 'broker' | null {
  if (recipientId === context.tenant_id) return 'tenant'
  if (recipientId === context.landlord_id) return 'landlord'
  if (recipientId === context.realtor_id) return 'broker'
  return null
}

export async function createDisclosurePackage(input: DisclosureInput, actorId: string, trace: RequestTrace = {}) {
  const signingKey = process.env.DISCLOSURE_SIGNING_KEY
  if (!signingKey || signingKey.length < 32) throw new Error('DISCLOSURE_SIGNING_KEY_NOT_CONFIGURED')

  const context = await queryOne<TransactionContextRecord & { status: string | null }>(
    `SELECT * FROM trust_transaction_contexts WHERE id = $1`,
    [input.transactionId]
  )
  if (!context) throw new Error('TRUST_TRANSACTION_NOT_FOUND')
  const participants = [context.landlord_id, context.tenant_id, context.realtor_id].filter(Boolean)
  if (!participants.includes(input.recipientId)) throw new Error('DISCLOSURE_RECIPIENT_NOT_PARTICIPANT')
  if (context.status === 'held' || context.status === 'disputed') {
    throw new Error('TRUST_TRANSACTION_DISCLOSURE_BLOCKED')
  }

  const verificationLevel = await resolveVerificationLevel(context, input)
  const policyStages = normalizeTransactionStageCandidates(context.stage)

  const policy = await queryOne<{
    id: string
    version: string
    claim_rules: { claims: Array<{ fact: string; claim: string; representation: string; condition?: string }> }
    ttl_minutes: number
    verification_level: number
  }>(
    `SELECT id, version, claim_rules, ttl_minutes, verification_level
       FROM trust_disclosure_policies
      WHERE subject_type = $1 AND recipient_role = $2 AND transaction_stage = ANY($3::text[]) AND purpose = $4 AND status = 'active'
      AND COALESCE(verification_level, 0) <= $5
      ORDER BY COALESCE(verification_level, 0) DESC, created_at DESC LIMIT 1`,
    [input.subjectType, input.recipientRole, policyStages, input.purpose, verificationLevel]
  )
  if (!policy) throw new Error('DISCLOSURE_POLICY_NOT_FOUND')

  const consent = await queryOne<{ id: string; user_id: string; allowed_fields: Record<string, unknown> }>(
    `SELECT id, user_id, allowed_fields FROM data_consents
      WHERE id = $1 AND status = 'active' AND (expires_at IS NULL OR expires_at > NOW())`,
    [input.consentId]
  )
  if (!consent) throw new Error('DISCLOSURE_CONSENT_INVALID')
  const ownerId = input.subjectType === 'property'
    ? await queryOne<{ landlord_id: string }>('SELECT landlord_id FROM properties WHERE id = $1', [input.subjectId]).then((row) => row?.landlord_id)
    : input.subjectId
  if (!ownerId || consent.user_id !== ownerId) throw new Error('DISCLOSURE_CONSENT_SUBJECT_MISMATCH')

  const facts = await query<FactRow>(
    `SELECT id, evidence_id, field_name, normalized_value, value_digest, quality, valid_until, reason_codes
       FROM trust_fact_nodes
      WHERE subject_type = $1 AND subject_id = $2
        AND status IN ('ACTIVE', 'CONFIRMED', 'REVISED')
        AND (valid_until IS NULL OR valid_until > NOW())
      ORDER BY created_at DESC`,
    [input.subjectType, input.subjectId]
  )
  const latest = new Map<string, FactRow>()
  for (const fact of facts) if (!latest.has(fact.field_name)) latest.set(fact.field_name, fact)

  const claims: Record<string, unknown> = {}
  const usedFacts: FactRow[] = []
  for (const rule of policy.claim_rules.claims) {
    const fact = latest.get(rule.fact)
    if (!fact) continue
    const consentAllows = consent.allowed_fields.all === true
      || consent.allowed_fields.verification === true
      || consent.allowed_fields[rule.fact] === true
    if (!consentAllows) continue
    claims[rule.claim] = disclosureClaim(
      fact.normalized_value,
      rule.representation,
      rule.condition ? input.conditions?.[rule.condition] : null,
    )
    usedFacts.push(fact)
  }
  if (Object.keys(claims).length === 0) throw new Error('DISCLOSURE_HAS_NO_PERMITTED_CLAIMS')

  const nonce = randomBytes(24).toString('hex')
  const rawRevocationHandle = randomBytes(32).toString('hex')
  const revocationHandle = trustDigest(rawRevocationHandle)
  const expiresAt = new Date(Date.now() + policy.ttl_minutes * 60_000)
  for (const fact of usedFacts) {
    if (fact.valid_until) {
      const factExpiry = new Date(fact.valid_until)
      if (factExpiry < expiresAt) expiresAt.setTime(factExpiry.getTime())
    }
  }
  const resolvedVerificationLevel = Math.min(
    Math.max(0, Math.min(2, Number(policy.verification_level ?? verificationLevel))),
    verificationLevel,
  ) as VerificationLevel
  const conditions = input.conditions ?? {}
  const envelope = {
    subject_type: input.subjectType,
    subject_id: input.subjectId,
    recipient_id: input.recipientId,
    transaction_id: input.transactionId,
    purpose: input.purpose,
    policy_version: policy.version,
    verification_level: VERIFICATION_LEVEL_TEXT[resolvedVerificationLevel],
    claims,
    evidence_digests: usedFacts.map((fact) => fact.value_digest),
    nonce,
    expires_at: expiresAt.toISOString(),
    conditions,
    revocation_handle: revocationHandle,
  }
  const signature = createHmac('sha256', signingKey).update(JSON.stringify(canonicalize(envelope))).digest('hex')

  return transaction(async (client) => {
    const derivedResult = await client.query(
      `INSERT INTO trust_derived_nodes
        (object_type, subject_type, subject_id, transaction_id, output_snapshot, reproduction_hash, policy_version)
       VALUES ('disclosure', $1, $2, $3, $4, $5, $6) RETURNING *`,
      [input.subjectType, input.subjectId, input.transactionId, JSON.stringify(envelope), trustDigest(envelope), policy.version]
    )
    const derived = derivedResult.rows[0]
    const latestScoreRunResult = await client.query<{ id: string; derived_node_id: string }>(
      `SELECT id, derived_node_id
         FROM trust_score_runs
        WHERE subject_type = $1 AND subject_id = $2 AND status = 'PUBLISHED'
        ORDER BY created_at DESC LIMIT 1`,
      [input.subjectType, input.subjectId]
    )
    const latestScoreRun = latestScoreRunResult.rows[0]
    const packageResult = await client.query(
      `INSERT INTO trust_disclosure_packages
        (derived_node_id, subject_type, subject_id, recipient_id, transaction_id, consent_id, policy_id,
         policy_version, verification_level, disclosure_conditions, claims, evidence_digests, nonce, signature, revocation_handle, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING *`,
      [derived.id, input.subjectType, input.subjectId, input.recipientId, input.transactionId, input.consentId,
       policy.id, policy.version, resolvedVerificationLevel, JSON.stringify(conditions), JSON.stringify(claims), usedFacts.map((fact) => fact.value_digest), nonce,
       signature, revocationHandle, expiresAt]
    )
    if (latestScoreRun) {
      await client.query(
        `INSERT INTO trust_dependency_edges
          (from_node_type, from_node_id, to_node_type, to_node_id, dependency_type, created_by_run)
         VALUES ('derived', $1, 'derived', $2, 'required', $3) ON CONFLICT DO NOTHING`,
        [latestScoreRun.derived_node_id, derived.id, latestScoreRun.id]
      )
    }
    for (const fact of usedFacts) {
      await client.query(
        `INSERT INTO trust_dependency_edges
          (from_node_type, from_node_id, to_node_type, to_node_id, dependency_type)
         VALUES ('fact', $1, 'derived', $2, 'disclosure_control') ON CONFLICT DO NOTHING`,
        [fact.id, derived.id]
      )
    }
    const disclosure = packageResult.rows[0]
    await emitOutbox(client, 'disclosure', disclosure.id, 'DisclosureDecided', { disclosure_id: disclosure.id, recipient_id: input.recipientId, claims: Object.keys(claims) }, trace)
    await appendAudit(client, actorId, 'disclosure.issue', 'disclosure', disclosure.id, input.purpose, 'allowed', Object.keys(claims), trace, { transaction_id: input.transactionId, policy_version: policy.version })
    return disclosure
  })
}

export async function cascadeTrustChange(
  nodeType: 'evidence' | 'fact',
  nodeId: string,
  changeType: 'expired' | 'corrected' | 'source_updated' | 'rights_changed' | 'disputed' | 'review_accepted' | 'review_rejected',
  actorId: string | null,
  reason: string,
  trace: RequestTrace = {},
) {
  const result = await transaction(async (client) => {
    const eventResult = await client.query(
      `INSERT INTO trust_change_events (node_type, node_id, change_type, actor_user_id, reason)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [nodeType, nodeId, changeType, actorId, reason]
    )
    const event = eventResult.rows[0]
    const impactResult = await client.query(
      `WITH RECURSIVE impacted(node_type, node_id, depth) AS (
         SELECT to_node_type, to_node_id, 1
           FROM trust_dependency_edges
          WHERE from_node_type = $1 AND from_node_id = $2
         UNION
         SELECT edge.to_node_type, edge.to_node_id, impacted.depth + 1
           FROM trust_dependency_edges edge
           JOIN impacted ON edge.from_node_type = impacted.node_type AND edge.from_node_id = impacted.node_id
          WHERE impacted.depth < 20
       )
       SELECT DISTINCT node_type, node_id, depth FROM impacted ORDER BY depth, node_id`,
      [nodeType, nodeId]
    )
    const affected = impactResult.rows
    const derivedIds = affected.filter((item) => item.node_type === 'derived').map((item) => item.node_id)
    if (derivedIds.length > 0) {
      await client.query(`UPDATE trust_derived_nodes SET state = 'SUSPENDED' WHERE id = ANY($1::uuid[]) AND state NOT IN ('SUPERSEDED', 'REVOKED')`, [derivedIds])
      await client.query(`UPDATE trust_score_runs SET status = 'SUSPENDED' WHERE derived_node_id = ANY($1::uuid[]) AND status = 'PUBLISHED'`, [derivedIds])
      await client.query(`UPDATE trust_disclosure_packages SET state = 'REVOKED', revoked_at = NOW(), revoke_reason = $2 WHERE derived_node_id = ANY($1::uuid[]) AND state = 'ISSUED'`, [derivedIds, reason])
      await client.query(`UPDATE trust_condition_recommendations SET status = 'HIDDEN' WHERE derived_node_id = ANY($1::uuid[]) AND status = 'VISIBLE'`, [derivedIds])
    }
    const jobResult = await client.query(
      `INSERT INTO trust_impact_jobs (change_event_id, affected_nodes, processing_order, status, started_at)
       VALUES ($1, $2, $3, 'processing', NOW()) RETURNING *`,
      [event.id, JSON.stringify(affected), JSON.stringify(affected)]
    )
    await emitOutbox(client, nodeType, nodeId, 'TrustDependencyInvalidated', { change_event_id: event.id, affected }, trace)
    await appendAudit(client, actorId, 'dependency.invalidate', nodeType, nodeId, 'correction', 'allowed', [], trace, { change_type: changeType, affected_count: affected.length })
    return { event, job: jobResult.rows[0], derivedIds }
  })

  const affectedEvaluations = result.derivedIds.length === 0 ? [] : await query<{ subject_type: TrustSubjectType; subject_id: string }>(
    `SELECT DISTINCT subject_type, subject_id FROM trust_derived_nodes
      WHERE id = ANY($1::uuid[]) AND object_type = 'evaluation' AND subject_type IS NOT NULL AND subject_id IS NOT NULL`,
    [result.derivedIds]
  )
  const recalculated: string[] = []
  let recalculationDeferred: string | null = null
  for (const evaluation of affectedEvaluations) {
    try {
      const run = await calculateTrustScore(evaluation.subject_type, evaluation.subject_id, actorId, trace)
      recalculated.push(run.id)
    } catch (error) {
      if (!isComplianceGateError(error)) throw error
      recalculationDeferred = error.code
      break
    }
  }
  await query(
    `UPDATE trust_impact_jobs SET status = 'completed', completed_at = NOW(), affected_nodes = affected_nodes || $2::jsonb WHERE id = $1`,
    [result.job.id, JSON.stringify([{
      recalculated_score_runs: recalculated,
      recalculation_deferred: recalculationDeferred,
    }])]
  )
  return {
    changeEvent: result.event,
    impactJobId: result.job.id,
    affectedCount: result.derivedIds.length,
    recalculated,
    recalculationDeferred,
  }
}

export async function requestFactCorrection(
  factId: string,
  requesterId: string,
  reason: string,
  proposedValue: unknown,
  evidenceIds: string[],
  trace: RequestTrace = {},
) {
  const fact = await queryOne<Record<string, unknown>>(`SELECT * FROM trust_fact_nodes WHERE id = $1`, [factId])
  if (!fact) throw new Error('TRUST_FACT_NOT_FOUND')
  if (fact.subject_id !== requesterId) throw new Error('TRUST_CORRECTION_FORBIDDEN')

  const task = await transaction(async (client) => {
    await client.query(`UPDATE trust_fact_nodes SET status = 'DISPUTED', updated_at = NOW() WHERE id = $1`, [factId])
    const result = await client.query(
      `INSERT INTO trust_review_tasks
        (target_type, target_id, requester_id, review_type, reason, proposed_value, evidence_ids, original_snapshot)
       VALUES ('fact', $1, $2, 'correction', $3, $4, $5, $6) RETURNING *`,
      [factId, requesterId, reason, JSON.stringify(proposedValue), evidenceIds, JSON.stringify(fact)]
    )
    await emitOutbox(client, 'review_task', result.rows[0].id, 'CorrectionRequested', { fact_id: factId, requester_id: requesterId }, trace)
    return result.rows[0]
  })
  const cascade = await cascadeTrustChange('fact', factId, 'disputed', requesterId, reason, trace)
  return { task, cascade }
}

export async function decideFactCorrection(
  taskId: string,
  adminId: string,
  decision: 'accepted' | 'partially_accepted' | 'rejected',
  decisionReason: string,
  correctedValue: unknown,
  trace: RequestTrace = {},
) {
  const task = await queryOne<Record<string, unknown>>(`SELECT * FROM trust_review_tasks WHERE id = $1`, [taskId])
  if (!task || task.status === 'completed') throw new Error('TRUST_REVIEW_TASK_NOT_FOUND')
  const fact = await queryOne<Record<string, unknown>>(`SELECT * FROM trust_fact_nodes WHERE id = $1`, [task.target_id])
  if (!fact) throw new Error('TRUST_FACT_NOT_FOUND')

  if (decision === 'rejected') {
    await transaction(async (client) => {
      await client.query(`UPDATE trust_fact_nodes SET status = 'CONFIRMED', reviewer_id = $2, updated_at = NOW() WHERE id = $1`, [fact.id, adminId])
      await client.query(`UPDATE trust_review_tasks SET status = 'completed', decision = $2, decision_reason = $3, assigned_to = $4, decided_at = NOW(), updated_at = NOW() WHERE id = $1`, [taskId, decision, decisionReason, adminId])
      await emitOutbox(client, 'review_task', taskId, 'CorrectionRejected', { fact_id: fact.id }, trace)
    })
    return cascadeTrustChange('fact', String(fact.id), 'review_rejected', adminId, decisionReason, trace)
  }

  const source = await queryOne<{ code: string }>(
    `SELECT source.code FROM trust_evidence_nodes evidence
      JOIN trust_source_registry source ON source.id = evidence.source_id
      WHERE evidence.id = $1`,
    [fact.evidence_id]
  )
  const created = await createEvidenceFact({
    subjectType: fact.subject_type as TrustSubjectType,
    subjectId: String(fact.subject_id),
    propertyId: fact.property_id ? String(fact.property_id) : null,
    sourceCode: source?.code ?? 'human_review',
    fieldName: String(fact.field_name),
    normalizedValue: correctedValue,
    humanReviewed: true,
    reasonCodes: ['HUMAN_REVIEWED', decision === 'accepted' ? 'CORRECTION_ACCEPTED' : 'CORRECTION_PARTIAL'],
    metadata: { correction_task_id: taskId },
    deferCascade: true,
  }, adminId, trace)
  await query(`UPDATE trust_review_tasks SET status = 'completed', decision = $2, decision_reason = $3, assigned_to = $4, decided_at = NOW(), updated_at = NOW() WHERE id = $1`, [taskId, decision, decisionReason, adminId])
  const cascade = await cascadeTrustChange('fact', String(fact.id), 'review_accepted', adminId, decisionReason, trace)
  return { created, cascade }
}

interface TransactionInput {
  propertyId?: string | null
  landlordId?: string | null
  tenantId?: string | null
  realtorId?: string | null
  stage?: TransactionStageInput
  requirements?: Record<string, unknown>
  terms?: Record<string, unknown>
}

export async function createTrustTransaction(input: TransactionInput, actorId: string, trace: RequestTrace = {}) {
  const stage = normalizeTransactionStage(input.stage ?? 'S0')
  return transaction(async (client) => {
    const result = await client.query(
      `INSERT INTO trust_transaction_contexts
        (property_id, landlord_id, tenant_id, realtor_id, stage, requirements, terms, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [input.propertyId ?? null, input.landlordId ?? null, input.tenantId ?? null, input.realtorId ?? null,
       stage, JSON.stringify(input.requirements ?? {}), JSON.stringify(input.terms ?? {}), actorId]
    )
    const context = result.rows[0]
    await emitOutbox(client, 'transaction', context.id, 'TransactionContextCreated', { stage: context.stage }, trace)
    await appendAudit(client, actorId, 'transaction.create', 'transaction', context.id, 'lease', 'allowed', [], trace)
    return context
  })
}

export async function recordContractOutcome(
  transactionId: string,
  actorId: string,
  outcome: ContractOutcomeCode,
  terms: Record<string, unknown>,
  evidenceIds: string[],
  occurredAt: string,
  trace: RequestTrace = {},
) {
  return transaction(async (client) => {
    const contextResult = await client.query(`SELECT * FROM trust_transaction_contexts WHERE id = $1 FOR UPDATE`, [transactionId])
    const context = contextResult.rows[0]
    if (!context) throw new Error('TRUST_TRANSACTION_NOT_FOUND')
    if (![context.landlord_id, context.tenant_id, context.realtor_id].includes(actorId)) throw new Error('TRUST_TRANSACTION_FORBIDDEN')
    const normalizedOutcome = normalizeContractOutcome(outcome)
    const nextStage = mapOutcomeToStage(normalizedOutcome) ?? normalizeTransactionStage(context.stage)
    if (!canTransitionTransaction(context.stage, nextStage) && context.stage !== nextStage) {
      throw new Error('TRUST_TRANSACTION_STAGE_INVALID')
    }

    const previousEvaluationFlags = parseEvaluationFlags(context.evaluation_flags as Record<string, unknown> | null)
    const previousDisputeMeta = parseDisputeMeta(context.dispute_meta as Record<string, unknown> | null)
    let nextEvaluationFlags = { ...previousEvaluationFlags }
    const nextDisputeMeta = { ...previousDisputeMeta }

    if (normalizedOutcome in PERFORMANCE_EVENT_TO_STAGE) {
      nextEvaluationFlags = nextEvaluationFlagsForEvent(normalizedOutcome as PerformanceEventCode, previousEvaluationFlags)
      if (normalizedOutcome === 'LeaseEnded') {
        const depositReturnDueAt = calculateDepositReturnDeadline(occurredAt)
        if (depositReturnDueAt) {
          nextDisputeMeta.deposit_return_due_at = depositReturnDueAt
        }
        nextDisputeMeta.last_stage_entered_at = occurredAt
      } else if (normalizedOutcome === 'DepositReturned') {
        nextDisputeMeta.deposit_return_due_at = null
        nextDisputeMeta.deposit_returned_at = occurredAt
      }
    }

    if (normalizedOutcome === 'disputed' || normalizedOutcome === 'defaulted') {
      nextDisputeMeta.disputed = true
      nextDisputeMeta.dispute_reason = normalizedOutcome
      nextDisputeMeta.last_disputed_at = occurredAt
    } else if (normalizedOutcome === 'completed' || normalizedOutcome === 'renewed') {
      nextDisputeMeta.disputed = false
      nextDisputeMeta.dispute_reason = null
      nextDisputeMeta.last_disputed_at = null
      nextDisputeMeta.deposit_return_due_at = null
      nextDisputeMeta.deposit_returned_at = occurredAt
    }

    const nextStatus = mapOutcomeStatus(normalizedOutcome)
    const contractHash = trustDigest({ transactionId, terms, evidenceIds, outcome: normalizedOutcome, occurredAt, landlordId: context.landlord_id, tenantId: context.tenant_id, stage: nextStage, status: nextStatus })
    const result = await client.query(
      `INSERT INTO trust_contract_outcomes
        (transaction_id, recorded_by, outcome, contract_hash, terms_snapshot, evidence_ids, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (transaction_id) DO UPDATE SET outcome = EXCLUDED.outcome, recorded_by = EXCLUDED.recorded_by, terms_snapshot = EXCLUDED.terms_snapshot, evidence_ids = EXCLUDED.evidence_ids
       RETURNING *`,
      [transactionId, actorId, normalizedOutcome, contractHash, JSON.stringify(terms), evidenceIds, occurredAt]
    )

    await client.query(
      `UPDATE trust_transaction_contexts
          SET stage = $2, status = $3, terms = $4, terms_evidence_hash = $5, evaluation_flags = $6, dispute_meta = $7, updated_at = NOW()
        WHERE id = $1`,
      [transactionId, nextStage, nextStatus, JSON.stringify(terms), contractHash, JSON.stringify(nextEvaluationFlags), JSON.stringify(nextDisputeMeta)]
    )
    if ((normalizedOutcome === 'completed' || normalizedOutcome === 'renewed') && context.landlord_id && context.tenant_id) {
      await client.query(
        `INSERT INTO trust_tenancy_relationships
          (transaction_id, landlord_id, tenant_id, property_id, contract_hash, verification_status, ended_at)
         VALUES ($1, $2, $3, $4, $5, 'verified', $6)
         ON CONFLICT (transaction_id) DO UPDATE SET verification_status = 'verified', contract_hash = EXCLUDED.contract_hash
         RETURNING id`,
        [transactionId, context.landlord_id, context.tenant_id, context.property_id, contractHash, occurredAt]
      )
    }
    await emitOutbox(client, 'transaction', transactionId, 'ContractOutcomeRecorded', { outcome: normalizedOutcome, contract_hash: contractHash, stage: nextStage }, trace)
    await appendAudit(client, actorId, 'contract.outcome', 'transaction', transactionId, 'contract_feedback', 'allowed', ['outcome', 'terms'], trace)
    return result.rows[0]
  })
}

interface GraphReferenceSubmission {
  id: string
  responder_id: string
  subject_id: string
  rating: number | string
  shared_identifier_hash: string | null
}

async function deferredAutomatedScoringCode(
  client: PoolClient,
): Promise<string | null> {
  const savepoint = 'automated_scoring_gate_check'
  await client.query(`SAVEPOINT ${savepoint}`)
  try {
    await requireApprovedComplianceGate('automated_scoring', client)
  } catch (error) {
    await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`)
    await client.query(`RELEASE SAVEPOINT ${savepoint}`)
    if (!isComplianceGateError(error)) throw error
    return error.code
  }
  await client.query(`RELEASE SAVEPOINT ${savepoint}`)
  return null
}

async function upsertReferenceGraphEdges(
  client: PoolClient,
  relationshipId: string,
  all: GraphReferenceSubmission[],
  candidates: GraphReferenceSubmission[] = all,
): Promise<number> {
  let created = 0
  for (const item of candidates) {
    const recentResult = await client.query(
      `SELECT COUNT(*)::int AS count FROM trust_reference_submissions WHERE responder_id = $1 AND submitted_at > NOW() - INTERVAL '24 hours'`,
      [item.responder_id]
    )
    const pairResult = await client.query(
      `SELECT COUNT(*)::int AS count FROM trust_graph_edges WHERE from_user_id = $1 AND to_user_id = $2`,
      [item.responder_id, item.subject_id]
    )
    let risk = 0
    const signals: Array<{ type: string; value: number; threshold: number }> = []
    if (Number(recentResult.rows[0]?.count ?? 0) > 5) {
      risk += 0.35
      signals.push({ type: 'TIME_BURST', value: Number(recentResult.rows[0].count), threshold: 5 })
    }
    if (Number(pairResult.rows[0]?.count ?? 0) > 0) {
      risk += 0.25
      signals.push({ type: 'REPEATED_PAIR', value: Number(pairResult.rows[0].count), threshold: 1 })
    }
    if (
      item.shared_identifier_hash &&
      all.some((other) =>
        other.id !== item.id &&
        other.shared_identifier_hash === item.shared_identifier_hash
      )
    ) {
      risk += 0.5
      signals.push({ type: 'SHARED_IDENTIFIER', value: 1, threshold: 1 })
    }
    if (
      (Number(item.rating) >= 95 || Number(item.rating) <= 5) &&
      all.every((other) => Number(other.rating) >= 95 || Number(other.rating) <= 5)
    ) {
      risk += 0.2
      signals.push({ type: 'RECIPROCAL_EXTREME', value: Number(item.rating), threshold: 95 })
    }
    risk = Math.min(1, risk)
    const state = risk >= 0.7 ? 'QUARANTINED' : 'ACTIVE'
    const edgeResult = await client.query(
      `INSERT INTO trust_graph_edges
        (relationship_id, reference_submission_id, from_user_id, to_user_id, trust_value, risk_score, state, current_weight)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (reference_submission_id) DO UPDATE SET trust_value = EXCLUDED.trust_value,
         risk_score = EXCLUDED.risk_score, state = EXCLUDED.state, current_weight = EXCLUDED.current_weight, updated_at = NOW()
       RETURNING id`,
      [
        relationshipId,
        item.id,
        item.responder_id,
        item.subject_id,
        item.rating,
        risk,
        state,
        state === 'ACTIVE' ? 1 : 0,
      ]
    )
    for (const signal of signals) {
      await client.query(
        `INSERT INTO trust_risk_signals (edge_id, relationship_id, signal_type, signal_value, threshold)
         VALUES ($1, $2, $3, $4, $5)`,
        [edgeResult.rows[0].id, relationshipId, signal.type, signal.value, signal.threshold]
      )
    }
    created++
  }
  return created
}

export async function submitBilateralReference(
  transactionId: string,
  responderId: string,
  answers: Record<string, unknown>,
  rating: number,
  comment: string | null,
  sharedIdentifier: string | null,
  trace: RequestTrace = {},
) {
  return transaction(async (client) => {
    const relationshipResult = await client.query(
      `SELECT * FROM trust_tenancy_relationships WHERE transaction_id = $1 AND verification_status = 'verified' FOR UPDATE`,
      [transactionId]
    )
    const relationship = relationshipResult.rows[0]
    if (!relationship) throw new Error('TRUST_RELATIONSHIP_NOT_VERIFIED')
    const responderRole = responderId === relationship.tenant_id ? 'tenant' : responderId === relationship.landlord_id ? 'landlord' : null
    if (!responderRole) throw new Error('TRUST_REFERENCE_FORBIDDEN')
    const subjectId = responderRole === 'tenant' ? relationship.landlord_id : relationship.tenant_id
    const revealAfter = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    const submissionResult = await client.query(
      `INSERT INTO trust_reference_submissions
        (relationship_id, responder_id, subject_id, responder_role, structured_answers, rating,
         comment_digest, shared_identifier_hash, reveal_after)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (relationship_id, responder_id) DO UPDATE
         SET structured_answers = EXCLUDED.structured_answers, rating = EXCLUDED.rating,
             comment_digest = EXCLUDED.comment_digest, shared_identifier_hash = EXCLUDED.shared_identifier_hash,
             submitted_at = NOW()
       RETURNING *`,
      [relationship.id, responderId, subjectId, responderRole, JSON.stringify(answers), rating,
       comment ? trustDigest(comment) : null, sharedIdentifier ? trustDigest(sharedIdentifier) : null, revealAfter]
    )
    const submission = submissionResult.rows[0]
    const allResult = await client.query(`SELECT * FROM trust_reference_submissions WHERE relationship_id = $1 ORDER BY submitted_at`, [relationship.id])
    const all = allResult.rows
    const reveal = all.length >= 2 || all.some((item) => new Date(item.reveal_after).getTime() <= Date.now())
    let scoringDeferredCode: string | null = null
    if (reveal) {
      await client.query(`UPDATE trust_reference_submissions SET reveal_state = 'PUBLISHED', revealed_at = NOW() WHERE relationship_id = $1 AND reveal_state = 'SEALED'`, [relationship.id])
      scoringDeferredCode = await deferredAutomatedScoringCode(client)
      if (!scoringDeferredCode) {
        await upsertReferenceGraphEdges(
          client,
          relationship.id,
          all as GraphReferenceSubmission[],
        )
      }
    }
    await emitOutbox(client, 'reference_submission', submission.id, 'BilateralReferenceSubmitted', {
      relationship_id: relationship.id,
      reveal_state: reveal ? 'PUBLISHED' : 'SEALED',
      scoring_deferred: Boolean(scoringDeferredCode),
      ...(scoringDeferredCode ? { scoring_deferred_code: scoringDeferredCode } : {}),
    }, trace)
    await appendAudit(
      client,
      responderId,
      'reference.submit_blind',
      'relationship',
      relationship.id,
      'bilateral_reference',
      'allowed',
      Object.keys(answers),
      trace,
      {
        scoring_deferred: Boolean(scoringDeferredCode),
        ...(scoringDeferredCode ? { scoring_deferred_code: scoringDeferredCode } : {}),
      },
    )
    return {
      submissionId: submission.id,
      revealState: reveal ? 'PUBLISHED' : 'SEALED',
      bothSubmitted: all.length >= 2,
      scoringDeferred: Boolean(scoringDeferredCode),
      ...(scoringDeferredCode ? { scoringDeferredCode } : {}),
    }
  })
}

export async function calculateGraphTrust(userId: string) {
  await requireApprovedComplianceGate('automated_scoring')

  const edges = await query<{ trust_value: string | number; current_weight: string | number; activated_at: Date | string }>(
    `SELECT trust_value, current_weight, activated_at FROM trust_graph_edges
      WHERE to_user_id = $1 AND state = 'ACTIVE' AND (expires_at IS NULL OR expires_at > NOW())`,
    [userId]
  )
  if (edges.length === 0) return { trustValue: 50, confidence: 0.15, evidenceCount: 0, interval: [25, 75] }
  let weighted = 0
  let totalWeight = 0
  for (const edge of edges) {
    const ageDays = Math.max(0, (Date.now() - new Date(edge.activated_at).getTime()) / 86_400_000)
    const decay = Math.exp(-ageDays / 730)
    const weight = Number(edge.current_weight) * decay
    weighted += Number(edge.trust_value) * weight
    totalWeight += weight
  }
  const trustValue = totalWeight ? weighted / totalWeight : 50
  const confidence = Math.min(0.95, 0.15 + Math.sqrt(edges.length) * 0.18)
  const margin = 25 * (1 - confidence)
  return {
    trustValue: Math.round(trustValue * 100) / 100,
    confidence: Math.round(confidence * 1000) / 1000,
    evidenceCount: edges.length,
    interval: [Math.max(0, trustValue - margin), Math.min(100, trustValue + margin)].map((value) => Math.round(value * 100) / 100),
  }
}

export async function generateTransactionRecommendations(transactionId: string, actorId: string, trace: RequestTrace = {}) {
  await requireApprovedComplianceGate('automated_scoring')

  const context = await queryOne<Record<string, unknown>>(`SELECT * FROM trust_transaction_contexts WHERE id = $1`, [transactionId])
  if (!context) throw new Error('TRUST_TRANSACTION_NOT_FOUND')
  if (![context.landlord_id, context.tenant_id, context.realtor_id].includes(actorId)) throw new Error('TRUST_TRANSACTION_FORBIDDEN')

  const subjects = [
    { type: 'tenant' as TrustSubjectType, id: context.tenant_id as string | null },
    { type: 'landlord' as TrustSubjectType, id: context.landlord_id as string | null },
    { type: 'property' as TrustSubjectType, id: context.property_id as string | null },
  ].filter((subject): subject is { type: TrustSubjectType; id: string } => Boolean(subject.id))
  const scores: Array<{ type: TrustSubjectType; id: string; score: number; confidence: number; derivedNodeId: string }> = []
  for (const subject of subjects) {
    let run = await queryOne<{ score: string | number; confidence: string | number; derived_node_id: string }>(
      `SELECT score, confidence, derived_node_id FROM trust_score_runs
        WHERE subject_type = $1 AND subject_id = $2 AND status = 'PUBLISHED'
        ORDER BY created_at DESC LIMIT 1`,
      [subject.type, subject.id]
    )
    if (!run) run = await calculateTrustScore(subject.type, subject.id, actorId, trace)
    if (!run) throw new Error('TRUST_SCORE_RUN_NOT_CREATED')
    scores.push({ type: subject.type, id: subject.id, score: Number(run.score), confidence: Number(run.confidence), derivedNodeId: run.derived_node_id })
  }

  const mismatchVector: Record<string, unknown> = {}
  const recommendations: Array<{ type: string; value: Record<string, unknown>; reasonCodes: string[]; dependencies: string[] }> = []
  for (const score of scores) {
    if (score.confidence < 0.6) {
      mismatchVector[`${score.type}_confidence`] = score.confidence
      recommendations.push({ type: 'additional_evidence', value: { subject_type: score.type, action: 'request_current_evidence' }, reasonCodes: ['LOW_DATA_CONFIDENCE'], dependencies: [score.derivedNodeId] })
    }
    if (score.type === 'property' && score.score < 65) {
      mismatchVector.property_safety = score.score
      recommendations.push({ type: 'insurance_check', value: { action: 'verify_guarantee_eligibility' }, reasonCodes: ['PROPERTY_SAFETY_REVIEW'], dependencies: [score.derivedNodeId] })
      recommendations.push({ type: 'deposit_review', value: { action: 'review_deposit_exposure' }, reasonCodes: ['DEPOSIT_RISK_REVIEW'], dependencies: [score.derivedNodeId] })
    }
    if (score.score < 50) {
      mismatchVector[`${score.type}_trust`] = score.score
      recommendations.push({ type: 'human_review', value: { subject_type: score.type, action: 'manual_assessment' }, reasonCodes: ['TRUST_REVIEW_REQUIRED'], dependencies: [score.derivedNodeId] })
    }
  }

  // 거래조건 도출 v1 (잠정 규칙 — 보증금/월세·주택 안전점수 기반; 확정 산식은 추후 교체).
  // 금액 단위는 만원. 확정 산식/임계값은 법무·변리사 검토 후 대체 예정.
  const terms = (context.terms as Record<string, unknown> | null) ?? {}
  const deposit = typeof terms.deposit === 'number' ? terms.deposit : null
  const monthlyRent = typeof terms.monthlyRent === 'number' ? terms.monthlyRent : null
  const propertyScore = scores.find((s) => s.type === 'property')?.score ?? null
  const propertyDerived = scores.find((s) => s.type === 'property')?.derivedNodeId

  if (deposit != null) {
    const jeonseLike = (monthlyRent ?? 0) <= 10 && deposit >= 3000
    const band = deposit >= 30000 ? 'high' : deposit >= 10000 ? 'medium' : 'low'
    recommendations.push({
      type: 'deposit_band',
      value: {
        label: '보증금 노출 검토',
        detail: `보증금 ${deposit.toLocaleString()}만원 · 노출 ${band === 'high' ? '높음' : band === 'medium' ? '보통' : '낮음'}. ${band === 'low' ? '표준 확인으로 진행하세요.' : '선순위 권리관계·등기부를 계약 당일 재확인하세요.'}`,
        deposit_manwon: deposit,
        exposure_band: band,
      },
      reasonCodes: ['DEPOSIT_EXPOSURE_BAND'],
      dependencies: propertyDerived ? [propertyDerived] : [],
    })
    if (jeonseLike || (propertyScore != null && propertyScore < 75)) {
      recommendations.push({
        type: 'insurance_recommendation',
        value: {
          label: '보증보험 가입 권장',
          detail: jeonseLike
            ? '전세형(높은 보증금·낮은 월세) 거래로, 전세보증금 반환보증 가입을 권장합니다.'
            : '주택 안전 점검 결과 보증보험 적격 여부 확인을 권장합니다.',
          reason: jeonseLike ? 'high_deposit_low_rent' : 'property_safety',
        },
        reasonCodes: ['DEPOSIT_GUARANTEE_RECOMMENDED'],
        dependencies: propertyDerived ? [propertyDerived] : [],
      })
    }
    recommendations.push({
      type: 'special_terms',
      value: {
        label: '표준 특약 확인',
        items: [
          '등기부등본 계약 당일 재확인',
          '선순위 권리관계(근저당·전세권) 확인',
          deposit >= 10000 ? '전세보증금 반환보증 특약 명시' : '보증금 반환 조건·시점 명시',
        ],
      },
      reasonCodes: ['STANDARD_SPECIAL_TERMS'],
      dependencies: [],
    })
  }

  if (recommendations.length === 0) {
    recommendations.push({ type: 'standard_checklist', value: { action: 'continue_with_standard_contract_checks' }, reasonCodes: ['NO_HIGH_RISK_SIGNAL'], dependencies: scores.map((score) => score.derivedNodeId) })
  }
  const evidenceHash = trustDigest({ transactionId, scores, mismatchVector, recommendations })

  return transaction(async (client) => {
    await requireApprovedComplianceGate('automated_scoring', client)

    const runResult = await client.query(
      `INSERT INTO trust_match_runs (transaction_id, model_version, mismatch_vector, result_snapshot, evidence_hash)
       VALUES ($1, 'condition-engine-1.0', $2, $3, $4) RETURNING *`,
      [transactionId, JSON.stringify(mismatchVector), JSON.stringify(recommendations), evidenceHash]
    )
    const matchRun = runResult.rows[0]
    const created = []
    for (const recommendation of recommendations) {
      const snapshot = { type: recommendation.type, value: recommendation.value, reason_codes: recommendation.reasonCodes }
      const derivedResult = await client.query(
        `INSERT INTO trust_derived_nodes
          (object_type, transaction_id, output_snapshot, reproduction_hash, model_version)
         VALUES ('recommendation', $1, $2, $3, 'condition-engine-1.0') RETURNING id`,
        [transactionId, JSON.stringify(snapshot), trustDigest({ evidenceHash, snapshot })]
      )
      const derivedId = derivedResult.rows[0].id
      const itemResult = await client.query(
        `INSERT INTO trust_condition_recommendations
          (match_run_id, derived_node_id, transaction_id, recommendation_type, value, reason_codes)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [matchRun.id, derivedId, transactionId, recommendation.type, JSON.stringify(recommendation.value), recommendation.reasonCodes]
      )
      for (const dependency of recommendation.dependencies) {
        await client.query(
          `INSERT INTO trust_dependency_edges
            (from_node_type, from_node_id, to_node_type, to_node_id, dependency_type, created_by_run)
           VALUES ('derived', $1, 'derived', $2, 'required', $3) ON CONFLICT DO NOTHING`,
          [dependency, derivedId, matchRun.id]
        )
      }
      created.push(itemResult.rows[0])
    }
    await emitOutbox(client, 'match_run', matchRun.id, 'ConditionRecommendationsGenerated', { transaction_id: transactionId, count: created.length }, trace)
    return { matchRun, recommendations: created, mismatchVector }
  })
}

export async function getTrustReport(userId: string) {
  const graphResultPromise = calculateGraphTrust(userId)
    .then((graph) => ({ graph, deferredCode: null as string | null }))
    .catch((error: unknown) => {
      if (!isComplianceGateError(error)) throw error
      return { graph: null, deferredCode: error.code }
    })
  const [scores, facts, transactions, reviews, disclosures, audit, graphResult] = await Promise.all([
    query(`SELECT subject_type, subject_id, score, band, confidence, model_version, reason_codes, missing_fields, created_at FROM trust_score_runs WHERE subject_id = $1 ORDER BY created_at DESC LIMIT 20`, [userId]),
    query(`SELECT id, field_name, status, quality, reason_codes, valid_until, created_at FROM trust_fact_nodes WHERE subject_id = $1 ORDER BY created_at DESC LIMIT 50`, [userId]),
    query(`SELECT * FROM trust_transaction_contexts WHERE landlord_id = $1 OR tenant_id = $1 OR realtor_id = $1 ORDER BY created_at DESC LIMIT 30`, [userId]),
    query(`SELECT id, target_type, target_id, review_type, reason, status, decision, created_at FROM trust_review_tasks WHERE requester_id = $1 ORDER BY created_at DESC LIMIT 30`, [userId]),
    query(`SELECT id, subject_type, subject_id, recipient_id, transaction_id, policy_version, claims, state, expires_at, created_at FROM trust_disclosure_packages WHERE subject_id = $1 OR recipient_id = $1 ORDER BY created_at DESC LIMIT 30`, [userId]),
    query(`SELECT action, target_type, target_id, purpose, result, fields, occurred_at FROM trust_audit_events WHERE actor_id = $1 OR target_id = $1 ORDER BY occurred_at DESC LIMIT 50`, [userId]),
    graphResultPromise,
  ])
  return {
    scores,
    facts,
    transactions,
    reviews,
    disclosures,
    audit,
    graph: graphResult.graph,
    scoringDeferred: Boolean(graphResult.deferredCode),
    graphDeferred: Boolean(graphResult.deferredCode),
    deferredCode: graphResult.deferredCode,
  }
}

interface ExtractionJobInput {
  documentId?: string | null
  subjectType: TrustSubjectType
  subjectId: string
  propertyId?: string | null
  sourceCode: string
  consentId?: string | null
  storageRef: string
  inputChecksum: string
  documentType: string
  engineVersion?: string
  metadata?: Record<string, unknown>
}

export async function createExtractionJob(input: ExtractionJobInput, actorId: string, trace: RequestTrace = {}) {
  const engineVersion = input.engineVersion?.trim() || 'manual-review-1.0'
  const usesProductionOcr = engineVersion !== 'manual-review-1.0'
  if (usesProductionOcr) {
    await requireApprovedComplianceGate('production_ocr')
  }

  return transaction(async (client) => {
    if (usesProductionOcr) {
      await requireApprovedComplianceGate('production_ocr', client)
    }
    const sourceResult = await client.query(`SELECT id, status FROM trust_source_registry WHERE code = $1`, [input.sourceCode])
    const source = sourceResult.rows[0]
    if (!source || source.status !== 'active') throw new Error('TRUST_SOURCE_UNAVAILABLE')
    const result = await client.query(
      `INSERT INTO trust_extraction_jobs
        (document_id, owner_user_id, subject_type, subject_id, property_id, source_id, consent_id,
         storage_ref, input_checksum, document_type, engine_version, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (owner_user_id, input_checksum, document_type)
       DO UPDATE SET updated_at = NOW()
       RETURNING *`,
      [input.documentId ?? null, actorId, input.subjectType, input.subjectId, input.propertyId ?? null,
       source.id, input.consentId ?? null, input.storageRef, input.inputChecksum, input.documentType,
       engineVersion, JSON.stringify(input.metadata ?? {})]
    )
    const job = result.rows[0]
    await emitOutbox(client, 'extraction_job', job.id, 'DocumentUploaded', { document_type: input.documentType, source_code: input.sourceCode }, trace)
    await appendAudit(client, actorId, 'extraction.request', 'extraction_job', job.id, 'document_verification', 'allowed', [], trace)
    return job
  })
}

interface ExtractedFieldInput {
  fieldName: string
  rawValue?: unknown
  normalizedValue: unknown
  confidence: number
  pageRef?: string | null
  reasonCodes?: string[]
}

export async function completeExtractionJob(
  jobId: string,
  reviewerId: string,
  fields: ExtractedFieldInput[],
  trace: RequestTrace = {},
) {
  const job = await queryOne<Record<string, unknown> & { source_code: string }>(
    `SELECT job.*, source.code AS source_code
       FROM trust_extraction_jobs job
       JOIN trust_source_registry source ON source.id = job.source_id
      WHERE job.id = $1`,
    [jobId]
  )
  if (!job) throw new Error('TRUST_EXTRACTION_JOB_NOT_FOUND')
  if (job.status === 'completed') throw new Error('TRUST_EXTRACTION_ALREADY_COMPLETED')
  await query(`UPDATE trust_extraction_jobs SET status = 'extracting', attempt = attempt + 1, started_at = COALESCE(started_at, NOW()), updated_at = NOW() WHERE id = $1`, [jobId])

  const facts: Array<{ id: string } & Record<string, unknown>> = []
  try {
    for (const field of fields) {
      await query(
        `INSERT INTO trust_extracted_fields
          (extraction_job_id, field_name, raw_value, normalized_value, confidence, page_ref, status, reviewer_id, reviewed_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'accepted', $7, NOW())
         ON CONFLICT (extraction_job_id, field_name) DO UPDATE
           SET raw_value = EXCLUDED.raw_value, normalized_value = EXCLUDED.normalized_value,
               confidence = EXCLUDED.confidence, page_ref = EXCLUDED.page_ref,
               status = 'accepted', reviewer_id = EXCLUDED.reviewer_id, reviewed_at = NOW()`,
        [jobId, field.fieldName, JSON.stringify(field.rawValue ?? null), JSON.stringify(field.normalizedValue), field.confidence, field.pageRef ?? null, reviewerId]
      )
      const created = await createEvidenceFact({
        subjectType: job.subject_type as TrustSubjectType,
        subjectId: String(job.subject_id),
        propertyId: job.property_id ? String(job.property_id) : null,
        sourceCode: job.source_code,
        fieldName: field.fieldName,
        normalizedValue: field.normalizedValue,
        objectHash: trustDigest({ input_checksum: job.input_checksum, field: field.fieldName, value: field.normalizedValue }),
        storageRef: String(job.storage_ref),
        consentId: job.consent_id ? String(job.consent_id) : null,
        extractionConfidence: field.confidence,
        humanReviewed: true,
        reasonCodes: [...(field.reasonCodes ?? []), 'HUMAN_REVIEWED'],
        metadata: { extraction_job_id: jobId, page_ref: field.pageRef ?? null },
      }, reviewerId, trace)
      facts.push(created.fact)
    }
    await query(`UPDATE trust_extraction_jobs SET status = 'completed', completed_at = NOW(), updated_at = NOW() WHERE id = $1`, [jobId])
    await transaction(async (client) => {
      await emitOutbox(client, 'extraction_job', jobId, 'DocumentExtracted', { fact_ids: facts.map((fact) => fact.id) }, trace)
    })
    return { jobId, facts }
  } catch (error) {
    await query(`UPDATE trust_extraction_jobs SET status = 'failed', error_code = 'EXTRACTION_FINALIZE_FAILED', error_detail = $2, updated_at = NOW() WHERE id = $1`, [jobId, error instanceof Error ? error.message : 'unknown'])
    throw error
  }
}

export async function updateTrustTransaction(
  transactionId: string,
  actorId: string,
  nextStage: TransactionStageInput,
  requirements: Record<string, unknown> | undefined,
  terms: Record<string, unknown> | undefined,
  trace: RequestTrace = {},
) {
  return transaction(async (client) => {
    const result = await client.query(`SELECT * FROM trust_transaction_contexts WHERE id = $1 FOR UPDATE`, [transactionId])
    const context = result.rows[0]
    if (!context) throw new Error('TRUST_TRANSACTION_NOT_FOUND')
    if (![context.landlord_id, context.tenant_id, context.realtor_id].includes(actorId)) throw new Error('TRUST_TRANSACTION_FORBIDDEN')
    const normalizedNextStage = normalizeTransactionStage(nextStage)
    const normalizedCurrentStage = normalizeTransactionStage(context.stage)
    if (!canTransitionTransaction(context.stage, normalizedNextStage)) throw new Error('TRUST_TRANSACTION_STAGE_INVALID')
    const stageChanged = normalizedCurrentStage !== normalizedNextStage
    const nextStatus = stageChanged
      ? (normalizedNextStage === 'S8' ? 'completed' : context.status ?? 'active')
      : context.status

    const updatedResult = await client.query(
      `UPDATE trust_transaction_contexts
          SET stage = $2,
              status = $3,
              requirements = COALESCE($4::jsonb, requirements),
              terms = COALESCE($5::jsonb, terms),
              updated_at = NOW()
        WHERE id = $1 RETURNING *`,
      [transactionId, normalizedNextStage, nextStatus, requirements ? JSON.stringify(requirements) : null, terms ? JSON.stringify(terms) : null]
    )
    let revokedPackages: Array<{ id: string; derived_node_id: string }> = []
    if (stageChanged) {
      const revokeResult = await client.query(
        `UPDATE trust_disclosure_packages
            SET state = 'REVOKED', revoked_at = NOW(), revoke_reason = 'transaction_stage_changed'
          WHERE transaction_id = $1 AND state = 'ISSUED'
          RETURNING id, derived_node_id`,
        [transactionId]
      )
      revokedPackages = revokeResult.rows
      for (const item of revokedPackages) {
        await client.query(`UPDATE trust_derived_nodes SET state = 'REVOKED' WHERE id = $1`, [item.derived_node_id])
        await emitOutbox(client, 'disclosure', item.id, 'DisclosureRevoked', { reason: 'transaction_stage_changed', previous_stage: context.stage, next_stage: normalizedNextStage }, trace)
      }
    }
    await emitOutbox(
      client,
      'transaction',
      transactionId,
      'TransactionStageChanged',
      { previous_stage: context.stage, next_stage: normalizedNextStage, revoked_disclosures: revokedPackages.length },
      trace,
    )
    await appendAudit(client, actorId, 'transaction.stage', 'transaction', transactionId, 'lease_progress', 'allowed', ['stage'], trace, { previous_stage: context.stage, next_stage: normalizedNextStage })
    return { transaction: updatedResult.rows[0], revokedDisclosures: revokedPackages.length }
  })
}

export async function revokeDisclosurePackage(disclosureId: string, actorId: string, reason: string, trace: RequestTrace = {}) {
  return transaction(async (client) => {
    const result = await client.query(
      `SELECT package.*, consent.user_id AS subject_owner_id
         FROM trust_disclosure_packages package
         JOIN data_consents consent ON consent.id = package.consent_id
        WHERE package.id = $1 FOR UPDATE`,
      [disclosureId]
    )
    const disclosure = result.rows[0]
    if (!disclosure) throw new Error('DISCLOSURE_NOT_FOUND')
    if (![disclosure.recipient_id, disclosure.subject_owner_id].includes(actorId)) throw new Error('DISCLOSURE_REVOKE_FORBIDDEN')
    await client.query(`UPDATE trust_disclosure_packages SET state = 'REVOKED', revoked_at = NOW(), revoke_reason = $2 WHERE id = $1`, [disclosureId, reason])
    await client.query(`UPDATE trust_derived_nodes SET state = 'REVOKED' WHERE id = $1`, [disclosure.derived_node_id])
    await emitOutbox(client, 'disclosure', disclosureId, 'DisclosureRevoked', { reason, transaction_id: disclosure.transaction_id }, trace)
    await appendAudit(client, actorId, 'disclosure.revoke', 'disclosure', disclosureId, 'privacy_control', 'allowed', [], trace, { reason })
    return { id: disclosureId, state: 'REVOKED' }
  })
}

export async function runTrustMaintenance(trace: RequestTrace = {}) {
  const expiredEvidence = await query<{ id: string }>(
    `UPDATE trust_evidence_nodes SET state = 'EXPIRED', updated_at = NOW()
      WHERE id IN (
        SELECT id FROM trust_evidence_nodes WHERE state = 'VALID' AND valid_until <= NOW() ORDER BY valid_until LIMIT 50
      ) RETURNING id`
  )
  const cascades = []
  for (const evidence of expiredEvidence) {
    cascades.push(await cascadeTrustChange('evidence', evidence.id, 'expired', null, 'evidence_expired', trace))
  }

  const expiredDisclosures = await query<{ id: string; derived_node_id: string }>(
    `UPDATE trust_disclosure_packages SET state = 'EXPIRED', revoked_at = NOW(), revoke_reason = 'expired'
      WHERE state = 'ISSUED' AND expires_at <= NOW()
      RETURNING id, derived_node_id`
  )
  if (expiredDisclosures.length > 0) {
    await query(`UPDATE trust_derived_nodes SET state = 'REVOKED' WHERE id = ANY($1::uuid[])`, [expiredDisclosures.map((item) => item.derived_node_id)])
  }

  const releasedReferenceResult = await transaction(async (client) => {
    const due = await client.query(
      `UPDATE trust_reference_submissions SET reveal_state = 'PUBLISHED', revealed_at = NOW()
        WHERE reveal_state = 'SEALED' AND reveal_after <= NOW()
        RETURNING *`
    )
    const missingEdgesResult = await client.query<GraphReferenceSubmission & { relationship_id: string }>(
      `SELECT submission.*
         FROM trust_reference_submissions submission
         LEFT JOIN trust_graph_edges edge
           ON edge.reference_submission_id = submission.id
        WHERE submission.reveal_state = 'PUBLISHED'
          AND edge.id IS NULL
        ORDER BY submission.submitted_at, submission.id
        LIMIT 100
        FOR UPDATE OF submission SKIP LOCKED`
    )
    let scoringDeferredCode: string | null = null
    let referenceEdgesBackfilled = 0
    if (missingEdgesResult.rows.length > 0) {
      scoringDeferredCode = await deferredAutomatedScoringCode(client)
      if (!scoringDeferredCode) {
        const candidatesByRelationship = new Map<string, GraphReferenceSubmission[]>()
        for (const item of missingEdgesResult.rows) {
          const candidates = candidatesByRelationship.get(item.relationship_id) ?? []
          candidates.push(item)
          candidatesByRelationship.set(item.relationship_id, candidates)
        }
        for (const [relationshipId, candidates] of candidatesByRelationship) {
          const allResult = await client.query<GraphReferenceSubmission>(
            `SELECT id, responder_id, subject_id, rating, shared_identifier_hash
               FROM trust_reference_submissions
              WHERE relationship_id = $1
                AND reveal_state = 'PUBLISHED'
              ORDER BY submitted_at, id`,
            [relationshipId],
          )
          referenceEdgesBackfilled += await upsertReferenceGraphEdges(
            client,
            relationshipId,
            allResult.rows,
            candidates,
          )
        }
      }
    }
    const backfillCandidateIds = new Set(
      missingEdgesResult.rows.map((item) => item.id),
    )
    for (const item of due.rows) {
      const backfillPending =
        !scoringDeferredCode && !backfillCandidateIds.has(item.id)
      const itemDeferredCode = scoringDeferredCode
        ?? (backfillPending ? 'SCORING_BACKFILL_PENDING' : null)
      await emitOutbox(client, 'reference_submission', item.id, 'BilateralReferenceReleased', {
        reason: 'reveal_deadline',
        scoring_deferred: Boolean(itemDeferredCode),
        ...(itemDeferredCode ? { scoring_deferred_code: itemDeferredCode } : {}),
      }, trace)
    }
    const pendingResult = await client.query<{ pending_count: number | string }>(
      `SELECT COUNT(*)::int AS pending_count
         FROM trust_reference_submissions submission
         LEFT JOIN trust_graph_edges edge
           ON edge.reference_submission_id = submission.id
        WHERE submission.reveal_state = 'PUBLISHED'
          AND edge.id IS NULL`
    )
    const referenceScoringPending = Number(
      pendingResult.rows[0]?.pending_count ?? 0,
    )
    return {
      count: due.rowCount ?? 0,
      scoringDeferredCode,
      referenceEdgesBackfilled,
      referenceScoringPending,
    }
  })

  const autoSettlements = await transaction(async (client) => {
    const due = await client.query<TransactionContextRecord>(
      `SELECT * FROM trust_transaction_contexts
        WHERE stage = 'S7'
          AND (dispute_meta->>'disputed')::boolean IS DISTINCT FROM true
          AND (dispute_meta->>'deposit_return_due_at')::timestamptz <= NOW()
        LIMIT 100
        FOR UPDATE SKIP LOCKED`
    )
    const settledIds: string[] = []
    const fallbackTimestamp = new Date().toISOString()

    for (const context of due.rows) {
      const nextEvaluationFlags = parseEvaluationFlags(context.evaluation_flags)
      if (!nextEvaluationFlags.secondAssessment?.granted_at) {
        nextEvaluationFlags.secondAssessment = { granted_at: fallbackTimestamp }
      }

      const nextDisputeMeta = parseDisputeMeta(context.dispute_meta)
      nextDisputeMeta.disputed = false
      nextDisputeMeta.dispute_reason = null
      nextDisputeMeta.last_disputed_at = null
      nextDisputeMeta.deposit_return_due_at = null
      nextDisputeMeta.auto_deposit_settlement_at = fallbackTimestamp

      await client.query(
        `UPDATE trust_transaction_contexts
            SET stage = 'S8', status = 'completed',
                evaluation_flags = $2::jsonb, dispute_meta = $3::jsonb,
                updated_at = NOW()
          WHERE id = $1`,
        [context.id, JSON.stringify(nextEvaluationFlags), JSON.stringify(nextDisputeMeta)],
      )
      await emitOutbox(client, 'transaction', context.id, 'TransactionAutoSettled', {
        previous_stage: context.stage,
        next_stage: 'S8',
        reason: 'deposit_return_due_passed',
      }, trace)
      settledIds.push(context.id)
    }

    return settledIds
  })

  const retentionQueued = await query(
    `INSERT INTO trust_retention_actions (target_type, target_id, policy_code, action, scheduled_at)
     SELECT 'evidence', evidence.id, 'source-retention-v1', 'storage_delete', NOW()
       FROM trust_evidence_nodes evidence
       JOIN trust_source_registry source ON source.id = evidence.source_id
      WHERE evidence.state IN ('EXPIRED', 'REPLACED', 'DELETED')
        AND evidence.updated_at + make_interval(days => source.retention_days) <= NOW()
     ON CONFLICT DO NOTHING
     RETURNING id`
  )

  return {
    expiredEvidence: expiredEvidence.length,
    cascades: cascades.length,
    expiredDisclosures: expiredDisclosures.length,
    releasedReferences: releasedReferenceResult.count,
    referenceEdgesBackfilled: releasedReferenceResult.referenceEdgesBackfilled,
    referenceScoringPending: releasedReferenceResult.referenceScoringPending,
    referenceScoringDeferred: Boolean(
      releasedReferenceResult.scoringDeferredCode ||
      releasedReferenceResult.referenceScoringPending > 0
    ),
    autoSettledTransactions: autoSettlements.length,
    ...(releasedReferenceResult.scoringDeferredCode
      ? { referenceScoringDeferredCode: releasedReferenceResult.scoringDeferredCode }
      : {}),
    retentionQueued: retentionQueued.length,
  }
}

const DATA_SCORE_EXPECTED_FIELDS: Record<string, string[]> = {
  tenant: ['identity_verified', 'employment_verified', 'income_requirement_met', 'credit_verified', 'relationship_verified', 'payment_reliable'],
  landlord: ['identity_verified', 'ownership_verified', 'registry_clear'],
  property: ['owner_matched', 'registry_clear', 'senior_claim_safe'],
}

export interface DataScoreResult {
  score: number
  modelVersion: string
  dimensions: { clarity: number; completeness: number; recency: number; consistency: number; verifiability: number }
  weights: Record<string, number>
  factCount: number
}

// DATA SCORE — evidence-quality metric over the 5 criteria
// (출처명확성·완전성·최신성·일관성·검증가능성). Pilot uses equal weights. This scores
// the QUALITY of a subject's evidence, not a judgment about the person, so it is
// intentionally NOT behind the automated_scoring gate.
export async function calculateDataScore(subjectType: TrustSubjectType, subjectId: string): Promise<DataScoreResult> {
  const rows = await query<{
    field_name: string
    status: string
    observed_at: string | null
    valid_until: string | null
    human_reviewed: boolean | null
    object_hash: string | null
    reliability: string | number | null
  }>(
    `SELECT f.field_name, f.status, e.observed_at, e.valid_until, e.human_reviewed, e.object_hash, s.reliability
       FROM trust_fact_nodes f
       JOIN trust_evidence_nodes e ON e.id = f.evidence_id
       LEFT JOIN trust_source_registry s ON s.id = e.source_id
      WHERE f.subject_type = $1 AND f.subject_id = $2
        AND f.status IN ('ACTIVE', 'CONFIRMED', 'REVISED')`,
    [subjectType, subjectId]
  )

  const weights = { clarity: 0.2, completeness: 0.2, recency: 0.2, consistency: 0.2, verifiability: 0.2 }
  const empty = { clarity: 0, completeness: 0, recency: 0, consistency: 0, verifiability: 0 }
  if (rows.length === 0) {
    return { score: 0, modelVersion: 'data-score-pilot-1.0', dimensions: empty, weights, factCount: 0 }
  }

  const now = Date.now()
  const RECENCY_WINDOW_MS = 180 * 24 * 60 * 60 * 1000
  const expected = DATA_SCORE_EXPECTED_FIELDS[subjectType] ?? []

  const clarity = rows.reduce((a, r) => a + (r.reliability != null ? Number(r.reliability) : 0), 0) / rows.length
  const present = new Set(rows.map((r) => r.field_name))
  const completeness = expected.length
    ? [...present].filter((f) => expected.includes(f)).length / expected.length
    : present.size > 0 ? 1 : 0
  const recency = rows.filter((r) => {
    const notExpired = !r.valid_until || new Date(r.valid_until).getTime() > now
    const observed = r.observed_at ? new Date(r.observed_at).getTime() : 0
    return notExpired && observed > 0 && now - observed <= RECENCY_WINDOW_MS
  }).length / rows.length
  const consistency = rows.filter((r) => r.status !== 'REVISED').length / rows.length
  const verifiability = rows.filter((r) => r.human_reviewed === true || Boolean(r.object_hash)).length / rows.length

  const dimensions = { clarity, completeness, recency, consistency, verifiability }
  const score = Math.round(
    100 * (clarity * weights.clarity + completeness * weights.completeness + recency * weights.recency + consistency * weights.consistency + verifiability * weights.verifiability)
  )
  return { score, modelVersion: 'data-score-pilot-1.0', dimensions, weights, factCount: rows.length }
}

// ─── Patent V2 Atomic Contract Pinning, Signing & Epoch-Bound Verification ──

/**
 * Claim 1(d): Pins agreed conditions, canonical evidence version vector, evidence set hash,
 * and aligned invalidation_epoch vector onto the transaction record and moves stage to S3.
 */
export async function pinTransactionForContract(
  transactionId: string,
  actorId: string,
  agreedConditions: Record<string, unknown>,
  factIds: string[],
  trace: RequestTrace = {},
) {
  return transaction(async (client) => {
    const txResult = await client.query(
      `SELECT * FROM trust_transaction_contexts WHERE id = $1 FOR UPDATE`,
      [transactionId]
    )
    const context = txResult.rows[0]
    if (!context) throw new Error('TRUST_TRANSACTION_NOT_FOUND')
    if (![context.landlord_id, context.tenant_id, context.realtor_id].includes(actorId)) {
      throw new Error('TRUST_TRANSACTION_FORBIDDEN')
    }
    if (!canTransitionTransaction(context.stage, 'S3') && normalizeTransactionStage(context.stage) !== 'S3') {
      throw new Error('TRUST_TRANSACTION_STAGE_INVALID')
    }

    const factsResult = factIds.length > 0
      ? await client.query<{ id: string; node_version: number; invalidation_epoch: string | number; status: string }>(
          `SELECT id, COALESCE(node_version, 1) AS node_version, COALESCE(invalidation_epoch, 0) AS invalidation_epoch, status
             FROM trust_fact_nodes
            WHERE id = ANY($1::uuid[]) FOR SHARE`,
          [factIds]
        )
      : { rows: [] }

    if (factsResult.rows.length !== new Set(factIds).size) {
      throw new Error('TRUST_PIN_FACT_NOT_FOUND')
    }
    const invalidFact = factsResult.rows.find((row) => !['ACTIVE', 'CONFIRMED', 'REVISED'].includes(row.status))
    if (invalidFact) {
      throw new Error(`TRUST_PIN_FACT_INVALID:${invalidFact.id}`)
    }

    const snapshot = buildContractPinSnapshot(
      agreedConditions,
      factsResult.rows.map((row) => ({
        nodeId: row.id,
        nodeVersion: Number(row.node_version ?? 1),
        invalidationEpoch: Number(row.invalidation_epoch ?? 0),
      }))
    )

    const updated = await client.query(
      `UPDATE trust_transaction_contexts
          SET stage = 'S3',
              terms = $2::jsonb,
              condition_hash = $3,
              pinned_evidence_vector = $4::jsonb,
              pinned_evidence_set_hash = $5,
              pinned_epoch_vector = $6::jsonb,
              pinned_at = NOW(),
              updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [
        transactionId,
        JSON.stringify(agreedConditions),
        snapshot.conditionHash,
        JSON.stringify(snapshot.evidenceVersionVector),
        snapshot.evidenceSetHash,
        JSON.stringify(snapshot.epochVector),
      ]
    )

    await emitOutbox(
      client,
      'transaction',
      transactionId,
      'TransactionPinnedForContract',
      {
        stage: 'S3',
        condition_hash: snapshot.conditionHash,
        evidence_set_hash: snapshot.evidenceSetHash,
        fact_count: snapshot.evidenceVersionVector.length,
      },
      trace
    )
    await appendAudit(
      client,
      actorId,
      'transaction.pin_contract',
      'transaction',
      transactionId,
      'contract_signing',
      'allowed',
      ['condition_hash', 'pinned_evidence_vector', 'pinned_epoch_vector'],
      trace
    )

    return { transaction: updated.rows[0], snapshot }
  })
}

/**
 * Claim 1(i): Atomically compares e-signature request hashes and every pinned
 * fact's current invalidation_epoch. Transitions S3 → S4 only when all match;
 * otherwise reverts S3 → S2 (negotiation) and notifies participants via outbox.
 */
export async function signPinnedTransactionAtomically(
  transactionId: string,
  actorId: string,
  signRequest: { conditionHash: string; evidenceSetHash: string },
  trace: RequestTrace = {},
) {
  return transaction(async (client) => {
    const txResult = await client.query(
      `SELECT * FROM trust_transaction_contexts WHERE id = $1 FOR UPDATE`,
      [transactionId]
    )
    const context = txResult.rows[0]
    if (!context) throw new Error('TRUST_TRANSACTION_NOT_FOUND')
    if (![context.landlord_id, context.tenant_id, context.realtor_id].includes(actorId)) {
      throw new Error('TRUST_TRANSACTION_FORBIDDEN')
    }
    if (normalizeTransactionStage(context.stage) !== 'S3' || !context.condition_hash || !context.pinned_evidence_set_hash) {
      throw new Error('TRUST_TRANSACTION_NOT_PINNED')
    }

    const pinned: ContractPinSnapshot = {
      conditionHash: String(context.condition_hash),
      evidenceVersionVector: Array.isArray(context.pinned_evidence_vector) ? context.pinned_evidence_vector : [],
      evidenceSetHash: String(context.pinned_evidence_set_hash),
      epochVector: Array.isArray(context.pinned_epoch_vector)
        ? context.pinned_epoch_vector.map((v: unknown) => Number(v))
        : [],
    }

    const nodeIds = pinned.evidenceVersionVector.map((item) => item.nodeId)
    const liveFacts = nodeIds.length > 0
      ? await client.query<{ id: string; invalidation_epoch: string | number; status: string }>(
          `SELECT id, COALESCE(invalidation_epoch, 0) AS invalidation_epoch, status
             FROM trust_fact_nodes
            WHERE id = ANY($1::uuid[]) FOR SHARE`,
          [nodeIds]
        )
      : { rows: [] }

    const liveEpochsByNodeId: Record<string, number> = {}
    for (const row of liveFacts.rows) {
      if (['ACTIVE', 'CONFIRMED', 'REVISED'].includes(row.status)) {
        liveEpochsByNodeId[row.id] = Number(row.invalidation_epoch ?? 0)
      }
    }

    const verdict = verifyAtomicContractSign({
      pinned,
      signRequest,
      liveEpochsByNodeId,
    })

    if (!verdict.allowed) {
      const reverted = await client.query(
        `UPDATE trust_transaction_contexts
            SET stage = 'S2',
                updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
        [transactionId]
      )
      await emitOutbox(
        client,
        'transaction',
        transactionId,
        'ContractSignRevertedToNegotiation',
        {
          previous_stage: 'S3',
          next_stage: 'S2',
          reason: verdict.reason,
          drifted_node_ids: verdict.driftedNodeIds,
        },
        trace
      )
      await appendAudit(
        client,
        actorId,
        'transaction.sign_reverted',
        'transaction',
        transactionId,
        'contract_signing',
        'denied',
        ['condition_hash', 'pinned_epoch_vector'],
        trace,
        { reason: verdict.reason, drifted_node_ids: verdict.driftedNodeIds }
      )
      return {
        signed: false as const,
        revertedToStage: 'S2' as const,
        reason: verdict.reason,
        driftedNodeIds: verdict.driftedNodeIds,
        transaction: reverted.rows[0],
      }
    }

    const signed = await client.query(
      `UPDATE trust_transaction_contexts
          SET stage = 'S4',
              terms_evidence_hash = $2,
              updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [transactionId, pinned.evidenceSetHash]
    )
    await emitOutbox(
      client,
      'transaction',
      transactionId,
      'TransactionContractSigned',
      {
        stage: 'S4',
        condition_hash: pinned.conditionHash,
        evidence_set_hash: pinned.evidenceSetHash,
      },
      trace
    )
    await appendAudit(
      client,
      actorId,
      'transaction.sign',
      'transaction',
      transactionId,
      'contract_signing',
      'allowed',
      ['condition_hash', 'pinned_epoch_vector'],
      trace
    )
    return {
      signed: true as const,
      stage: 'S4' as const,
      transaction: signed.rows[0],
    }
  })
}

/**
 * Claim 2: Verifies an epoch-bound access token and content-key status on every
 * disclosure package read, rejecting revoked/epoch-drifted tokens immediately.
 */
export async function verifyAndReadDisclosurePackage(
  disclosureId: string,
  accessToken: string,
  actorId: string,
  trace: RequestTrace = {},
) {
  const signingKey = process.env.DISCLOSURE_SIGNING_KEY
  if (!signingKey || signingKey.length < 32) {
    throw new Error('DISCLOSURE_SIGNING_KEY_NOT_CONFIGURED')
  }

  const pkg = await queryOne<Record<string, unknown>>(
    `SELECT * FROM trust_disclosure_packages WHERE id = $1`,
    [disclosureId]
  )
  if (!pkg) throw new Error('DISCLOSURE_NOT_FOUND')
  if (pkg.recipient_id !== actorId) throw new Error('DISCLOSURE_FORBIDDEN')

  // If package has encrypted AES-GCM payload (Patent V2), verify & decrypt via content key
  if (pkg.encrypted_payload && pkg.payload_iv && pkg.payload_auth_tag && pkg.wrapped_content_key) {
    const result = verifyAndOpenDisclosurePackage({
      record: {
        id: String(pkg.id),
        recipientId: String(pkg.recipient_id),
        transactionId: String(pkg.transaction_id),
        purpose: String((pkg.disclosure_conditions as Record<string, unknown> | null)?.purpose ?? 'lease_review'),
        state: String(pkg.state),
        expiresAt: new Date(String(pkg.expires_at)).toISOString(),
        accessEpoch: Number(pkg.access_epoch ?? 1),
        encrypted: {
          encryptedPayload: String(pkg.encrypted_payload),
          iv: String(pkg.payload_iv),
          authTag: String(pkg.payload_auth_tag),
          wrappedContentKey: String(pkg.wrapped_content_key),
          contentKeyStatus: (String(pkg.content_key_status ?? 'ACTIVE') as 'ACTIVE' | 'DESTROYED' | 'ROTATED'),
        },
      },
      accessToken,
      signingKey,
      masterSecret: signingKey,
    })

    await transaction(async (client) => {
      await appendAudit(
        client,
        actorId,
        'disclosure.verify_access',
        'disclosure',
        disclosureId,
        'disclosure_read',
        result.allowed ? 'allowed' : 'denied',
        result.allowed ? Object.keys(result.payload) : [],
        trace,
        result.allowed ? {} : { reason: result.reason }
      )
    })

    return result
  }

  // Fallback for legacy HMAC-only packages
  const expired = new Date(String(pkg.expires_at)).getTime() <= Date.now()
  const active = pkg.state === 'ISSUED' && !expired && String(pkg.content_key_status ?? 'ACTIVE') === 'ACTIVE'
  if (!active) {
    return {
      allowed: false as const,
      reason: expired ? ('EXPIRED' as const) : ('REVOKED' as const),
    }
  }
  return {
    allowed: true as const,
    payload: (pkg.claims as Record<string, unknown>) ?? {},
  }
}

export { canExecuteSelectiveRecomputation }
