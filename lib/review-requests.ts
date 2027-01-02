/**
 * 계약 후 상호 평가 요청.
 *
 * "확인된 거래"(lib/broker-profiles.ts confirmedTransactionWhere)가 최근 30일 안에 끝나면
 * 그 거래의 임대인·임차인에게 1인 1회 평가 요청 메일을 보낸다. 메일 링크는 무작위 토큰
 * 화면(/reviews/request/[token])으로 가고, 로그인한 사용자가 토큰의 수신자와 같아야 열린다.
 *
 * 원칙
 * - 메일 제목·본문에 상대방 이름·주소·금액을 넣지 않는다.
 * - 평가 대상은 역할로만 부른다("거래 상대(임대인)", "담당 공인중개사"). 상대방 사용자 ID는
 *   화면·API 응답에 내보내지 않고, 제출 때도 역할 키로만 받는다.
 * - 평가는 기존 reviews 표에 쓴다(listing_id 는 null). 한줄평은 공개하지 않는다.
 */
import { randomBytes } from 'crypto'
import { z } from 'zod'
import { query, queryOne, transaction } from '@/lib/db'
import { sendEmail } from '@/lib/email'
import { logger } from '@/lib/logger'
import { CONFIRMED_OUTCOMES, confirmedTransactionWhere } from '@/lib/broker-profiles'

/** 운영 DB에 표를 만들고 메일 발송을 확인한 뒤에만 켠다. 런타임에 읽어야 빌드 시점 값으로 굳지 않는다. */
export function reviewRequestsEnabled(): boolean {
  return process.env.REVIEW_REQUESTS_ENABLED === 'true'
}

export const WINDOW_DAYS = 30
export const BATCH = 200

/** randomBytes(32) base64url = 43자. 표 칸은 64자. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

export function generateToken(): string {
  return randomBytes(32).toString('base64url')
}

const NIL_UUID = '00000000-0000-0000-0000-000000000000'

/** 모든 중개사의 확인된 거래. $1 = CONFIRMED_OUTCOMES. */
const CONFIRMED_ANY_REALTOR = confirmedTransactionWhere('t.realtor_id', '$1::text[]')

/** 결과가 최근 WINDOW_DAYS 안에 있었던 거래만. 미래 날짜로 적힌 결과는 아직 보내지 않는다. */
const RECENT = `o.occurred_at > NOW() - make_interval(days => $2::int) AND o.occurred_at <= NOW()`

const ACTIVE_RECIPIENT = `u.deleted_at IS NULL AND u.email IS NOT NULL AND btrim(u.email) <> ''`

/** 1단계: 대상 거래를 거래 id 순으로 훑는다. */
export const CANDIDATE_TRANSACTIONS_SQL = `
  SELECT t.id, t.landlord_id, t.tenant_id
    FROM trust_contract_outcomes o
    JOIN trust_transaction_contexts t ON t.id = o.transaction_id
   WHERE ${CONFIRMED_ANY_REALTOR}
     AND ${RECENT}
     AND t.id > $3::uuid
   ORDER BY t.id
   LIMIT $4`

/** 임대인·임차인 행을 만든다. 이미 있으면(이미 보냈거나 보낼 예정) 건드리지 않는다. 탈퇴·이메일 없음은 만들지 않는다. */
export const INSERT_REQUESTS_SQL = `
  INSERT INTO review_requests (transaction_id, recipient_id, token)
  SELECT v.transaction_id, v.recipient_id, v.token
    FROM unnest($1::uuid[], $2::uuid[], $3::text[]) AS v(transaction_id, recipient_id, token)
    JOIN users u ON u.id = v.recipient_id
   WHERE ${ACTIVE_RECIPIENT}
  ON CONFLICT (transaction_id, recipient_id) DO NOTHING`

/**
 * 2단계: 아직 안 보낸 행. 보내기 직전에 거래 조건·기간·수신자 상태를 다시 본다 —
 * 결과가 취소로 바뀌었거나, 수신자가 탈퇴했거나, 30일이 지났으면 보내지 않는다.
 */
export const UNSENT_SQL = `
  SELECT rr.id, rr.token, u.email
    FROM review_requests rr
    JOIN users u ON u.id = rr.recipient_id
    JOIN trust_transaction_contexts t ON t.id = rr.transaction_id
    JOIN trust_contract_outcomes o ON o.transaction_id = t.id
   WHERE rr.sent_at IS NULL
     AND rr.id > $3::uuid
     AND rr.recipient_id IN (t.landlord_id, t.tenant_id)
     AND ${ACTIVE_RECIPIENT}
     AND ${CONFIRMED_ANY_REALTOR}
     AND ${RECENT}
   ORDER BY rr.id
   LIMIT $4`

export const MARK_SENT_SQL = `UPDATE review_requests SET sent_at = NOW() WHERE id = $1 AND sent_at IS NULL`

export function reviewRequestEmail(baseUrl: string, token: string) {
  const url = `${baseUrl}/reviews/request/${token}`
  const optOut = '이 메일은 계약 1건당 한 번만 보내며, 같은 계약으로 다시 보내지 않습니다. 평가 요청 메일을 받고 싶지 않으면 이 메일에 회신해 주세요.'
  const text = [
    '최근 입주해에 기록된 계약이 마무리됐습니다.',
    '거래 상대와 담당 중개사에 대한 평가를 남겨 주세요. 1분이면 됩니다.',
    '한줄평은 공개하지 않습니다.',
    '',
    `평가 남기기(로그인 필요): ${url}`,
    '',
    optOut,
  ].join('\n')
  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #262220;">
      <h2 style="margin:0 0 12px;">계약이 마무리됐습니다</h2>
      <p>최근 입주해에 기록된 계약이 마무리됐습니다. 거래 상대와 담당 중개사에 대한 평가를 남겨 주세요. 1분이면 됩니다.</p>
      <p>한줄평은 공개하지 않습니다.</p>
      <p><a href="${url}" style="display:inline-block;padding:12px 20px;background:#18342E;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">평가 남기기</a></p>
      <p style="color:#8a817a;font-size:13px;">로그인한 뒤에 열립니다.</p>
      <p style="margin-top:24px;color:#8a817a;font-size:12px;">${optOut}</p>
    </div>`
  return { subject: '[입주해] 계약이 마무리됐어요. 평가를 남겨 주세요', text, html }
}

interface CandidateRow {
  id: string
  landlord_id: string
  tenant_id: string
}

interface UnsentRow {
  id: string
  token: string
  email: string
}

/** 1단계: 최근 확인된 거래의 임대인·임차인 행을 만든다. 만든 행 수가 아니라 훑은 거래 수를 돌려준다. */
export async function createPendingRequests(): Promise<number> {
  const outcomes = [...CONFIRMED_OUTCOMES]
  let after = NIL_UUID
  let scanned = 0
  for (;;) {
    const rows = await query<CandidateRow>(CANDIDATE_TRANSACTIONS_SQL, [outcomes, WINDOW_DAYS, after, BATCH])
    if (rows.length === 0) break
    scanned += rows.length
    after = rows[rows.length - 1].id
    const txIds: string[] = []
    const recipients: string[] = []
    const tokens: string[] = []
    for (const row of rows) {
      for (const recipient of [row.landlord_id, row.tenant_id]) {
        txIds.push(row.id)
        recipients.push(recipient)
        tokens.push(generateToken())
      }
    }
    await query(INSERT_REQUESTS_SQL, [txIds, recipients, tokens])
    if (rows.length < BATCH) break
  }
  return scanned
}

/**
 * 2단계: 안 보낸 행을 보낸다. 성공하면 sent_at 을 채우고, 실패하면 남겨서 다음 실행에 다시 보낸다.
 * 실패한 행을 같은 실행에서 다시 읽지 않도록 id 순으로 한 번만 훑는다.
 */
export async function sendPendingRequests(baseUrl: string) {
  const outcomes = [...CONFIRMED_OUTCOMES]
  let after = NIL_UUID
  let due = 0
  let sent = 0
  let failed = 0
  for (;;) {
    const rows = await query<UnsentRow>(UNSENT_SQL, [outcomes, WINDOW_DAYS, after, BATCH])
    if (rows.length === 0) break
    due += rows.length
    after = rows[rows.length - 1].id
    for (const row of rows) {
      const mail = reviewRequestEmail(baseUrl, row.token)
      const result = await sendEmail({ to: row.email, ...mail, idempotencyKey: `review-request-${row.id}` }).catch((error) => {
        logger.error('[review-requests] send failed', { error })
        return { success: false as const }
      })
      if (result.success) {
        await query(MARK_SENT_SQL, [row.id])
        sent++
      } else {
        failed++
      }
    }
    if (rows.length < BATCH) break
  }
  return { due, sent, failed }
}

export async function dispatchReviewRequests(baseUrl: string) {
  const transactions = await createPendingRequests()
  const result = await sendPendingRequests(baseUrl)
  return { transactions, ...result }
}

// ─── 평가 화면 ──────────────────────────────────────────────

export type TargetKey = 'counterpart' | 'broker'

export interface ReviewTarget {
  key: TargetKey
  label: string
  existing: { rating: number; comment: string | null } | null
}

export interface ResolvedRequest {
  recipientId: string
  targets: ReviewTarget[]
  /** 서버 안에서만 쓴다. 응답에 넣지 않는다. */
  revieweeIds: Partial<Record<TargetKey, string>>
}

export type LoadResult =
  | { status: 'ok'; request: ResolvedRequest }
  | { status: 'not_found' }
  | { status: 'forbidden' }

/** 토큰의 거래가 지금도 확인된 거래인지 함께 본다(결과가 취소로 바뀌면 열리지 않는다). */
export const REQUEST_BY_TOKEN_SQL = `
  SELECT rr.recipient_id, t.landlord_id, t.tenant_id, t.realtor_id
    FROM review_requests rr
    JOIN trust_transaction_contexts t ON t.id = rr.transaction_id
    JOIN trust_contract_outcomes o ON o.transaction_id = t.id
   WHERE rr.token = $2
     AND ${CONFIRMED_ANY_REALTOR}`

const ACTIVE_USERS_SQL = `SELECT id FROM users WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`

const EXISTING_REVIEWS_SQL = `
  SELECT DISTINCT ON (reviewee_id) reviewee_id, rating, comment
    FROM reviews
   WHERE reviewer_id = $1 AND reviewee_id = ANY($2::uuid[]) AND listing_id IS NULL
   ORDER BY reviewee_id, updated_at DESC NULLS LAST`

export async function loadReviewRequest(token: string, userId: string): Promise<LoadResult> {
  if (!TOKEN_PATTERN.test(token)) return { status: 'not_found' }
  const row = await queryOne<{ recipient_id: string; landlord_id: string; tenant_id: string; realtor_id: string | null }>(
    REQUEST_BY_TOKEN_SQL,
    [[...CONFIRMED_OUTCOMES], token]
  )
  if (!row) return { status: 'not_found' }
  if (row.recipient_id !== userId) return { status: 'forbidden' }

  const isLandlord = row.recipient_id === row.landlord_id
  const isTenant = row.recipient_id === row.tenant_id
  if (!isLandlord && !isTenant) return { status: 'forbidden' }

  const candidates: { key: TargetKey; id: string | null; label: string }[] = [
    { key: 'counterpart', id: isLandlord ? row.tenant_id : row.landlord_id, label: isLandlord ? '거래 상대(임차인)' : '거래 상대(임대인)' },
    { key: 'broker', id: row.realtor_id, label: '담당 공인중개사' },
  ]
  const ids = candidates.map((c) => c.id).filter((id): id is string => !!id && id !== userId)
  const active = new Set((await query<{ id: string }>(ACTIVE_USERS_SQL, [ids])).map((r) => r.id))
  const live = candidates.filter((c) => c.id && active.has(c.id))
  if (live.length === 0) return { status: 'not_found' }

  const existingRows = await query<{ reviewee_id: string; rating: number; comment: string | null }>(
    EXISTING_REVIEWS_SQL,
    [userId, live.map((c) => c.id)]
  )
  const existing = new Map(existingRows.map((r) => [r.reviewee_id, { rating: Number(r.rating), comment: r.comment }]))

  const revieweeIds: Partial<Record<TargetKey, string>> = {}
  const targets = live.map((c) => {
    revieweeIds[c.key] = c.id as string
    return { key: c.key, label: c.label, existing: existing.get(c.id as string) ?? null }
  })
  return { status: 'ok', request: { recipientId: row.recipient_id, targets, revieweeIds } }
}

export const submitSchema = z.object({
  reviews: z
    .array(
      z.object({
        target: z.enum(['counterpart', 'broker']),
        rating: z.number().int().min(1, '별점을 골라 주세요').max(5, '별점은 1~5점이에요'),
        comment: z.string().max(200, '한줄평은 200자 이하로 써 주세요').optional().nullable(),
      })
    )
    .min(1, '평가할 대상을 하나 이상 골라 주세요')
    .max(2)
    .refine((list) => new Set(list.map((r) => r.target)).size === list.length, '같은 대상을 두 번 평가할 수 없어요'),
})

export type SubmitInput = z.infer<typeof submitSchema>

/**
 * reviews 의 UNIQUE(reviewer_id, reviewee_id, listing_id) 는 listing_id 가 null 이면 걸리지 않는다
 * (PostgreSQL은 NULL 끼리 같다고 보지 않는다). 그래서 ON CONFLICT 대신, 같은 쌍에 잠금을 걸고
 * listing_id 가 null 인 행을 고친 뒤 없으면 새로 쓴다. 두 번 눌러도 행이 둘 생기지 않는다.
 */
export const LOCK_PAIR_SQL = `SELECT pg_advisory_xact_lock(hashtext($1))`
export const UPDATE_REVIEW_SQL = `
  UPDATE reviews SET rating = $3, comment = $4, updated_at = NOW()
   WHERE reviewer_id = $1 AND reviewee_id = $2 AND listing_id IS NULL
  RETURNING id`
export const INSERT_REVIEW_SQL = `
  INSERT INTO reviews (reviewer_id, reviewee_id, listing_id, rating, comment)
  VALUES ($1, $2, NULL, $3, $4)`

export async function saveRequestedReviews(request: ResolvedRequest, input: SubmitInput): Promise<number> {
  const reviewerId = request.recipientId
  const items = input.reviews.map((r) => {
    const revieweeId = request.revieweeIds[r.target]
    if (!revieweeId) throw new ReviewTargetError()
    const comment = r.comment?.trim() ? r.comment.trim() : null
    return { revieweeId, rating: r.rating, comment }
  })
  await transaction(async (client) => {
    for (const item of items) {
      await client.query(LOCK_PAIR_SQL, [`review:${reviewerId}:${item.revieweeId}`])
      const updated = await client.query(UPDATE_REVIEW_SQL, [reviewerId, item.revieweeId, item.rating, item.comment])
      if (!updated.rowCount) {
        await client.query(INSERT_REVIEW_SQL, [reviewerId, item.revieweeId, item.rating, item.comment])
      }
    }
  })
  return items.length
}

export class ReviewTargetError extends Error {
  constructor() {
    super('REVIEW_TARGET_UNAVAILABLE')
  }
}
