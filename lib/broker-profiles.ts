import { randomBytes } from 'crypto'
import { z } from 'zod'
import { query, queryOne } from './db'

/**
 * 중개사 공개 프로필.
 *
 * 원칙
 * - 공개는 중개사 본인이 켜야만 된다(기본 비공개).
 * - 점수·등급·순위를 만들지 않는다(신용정보법·명예훼손 위험). 확인된 사실의 건수와
 *   평균 별점만 보인다.
 * - 건수가 MIN_PUBLIC_COUNT 미만이면 숫자를 숨긴다. 1~2건이면 보는 사람이 개별 거래나
 *   평가자를 짐작할 수 있기 때문이다.
 * - 주소·전화·이메일·거래 상대방 정보는 이 모듈 밖으로 내보내지 않는다.
 */

/** 운영 DB에 표를 만든 뒤에만 켠다. 런타임에 읽어야 빌드 시점 값으로 굳지 않는다. */
export function brokerProfilesEnabled(): boolean {
  return process.env.BROKER_PROFILES_ENABLED === 'true'
}

export const MIN_PUBLIC_COUNT = 3

/** 확인된 거래로 인정하는 결과. 계약이 실제로 끝났거나 갱신된 건만 센다. */
export const CONFIRMED_OUTCOMES = ['completed', 'renewed'] as const

export function isConfirmedOutcome(outcome: string): boolean {
  return (CONFIRMED_OUTCOMES as readonly string[]).includes(outcome)
}

// ── slug ────────────────────────────────────────────────────────────────

const SLUG_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789' // 헷갈리는 l·o·0·1 제외 (32자)
export const SLUG_LENGTH = 16
export const SLUG_PATTERN = /^[a-z0-9]{12,32}$/

/** 16자 × 5비트 = 80비트. 순번·이름에서 만들지 않으므로 다른 중개사 페이지를 훑을 수 없다. */
export function generateSlug(): string {
  const bytes = randomBytes(SLUG_LENGTH)
  let out = ''
  for (let i = 0; i < SLUG_LENGTH; i++) out += SLUG_ALPHABET[bytes[i] & 31]
  return out
}

// ── 공개 요약 ────────────────────────────────────────────────────────────

export type CountSummary = { shown: true; count: number } | { shown: false }
export type ReviewSummary = { shown: true; count: number; average: number } | { shown: false }

export function summarizeTransactions(confirmedCount: number): CountSummary {
  return confirmedCount >= MIN_PUBLIC_COUNT ? { shown: true, count: confirmedCount } : { shown: false }
}

export function summarizeReviews(count: number, average: number | null): ReviewSummary {
  if (count < MIN_PUBLIC_COUNT || average === null || !Number.isFinite(average)) return { shown: false }
  return { shown: true, count, average: Math.round(average * 10) / 10 }
}

export interface PublicBrokerProfile {
  displayName: string
  officeName: string | null
  /** 가입 연·월만. 일자는 내보내지 않는다. */
  joinedYear: number
  joinedMonth: number
  transactions: CountSummary
  reviews: ReviewSummary
}

/**
 * "확인된 거래"의 조건. 중개사 혼자 거래를 만들고 결과를 적어 건수를 부풀릴 수 없게 한다.
 * - 결과가 completed/renewed
 * - 그 거래의 realtor_id 가 이 중개사
 * - 임대인·임차인이 둘 다 있고, 둘 다 중개사 본인이 아니며 서로 다름
 * - 결과를 기록한 사람이 임대인이나 임차인(중개사 본인 기록은 세지 않음)
 * t 는 trust_transaction_contexts, o 는 trust_contract_outcomes 별칭.
 *
 * realtor 는 중개사 자리에 들어갈 SQL 식, outcomes 는 결과 목록 식이다. 특정 중개사를 보지 않고
 * 모든 확인된 거래를 훑을 때는 realtor 에 't.realtor_id' 를 넣는다(중개사 없는 거래는 빠진다).
 * 값은 넣지 말고 자리표시자·열 이름만 넣는다.
 */
export function confirmedTransactionWhere(realtor: string, outcomes: string): string {
  return `
         t.realtor_id = ${realtor}
     AND o.outcome = ANY(${outcomes})
     AND t.landlord_id IS NOT NULL
     AND t.tenant_id IS NOT NULL
     AND t.landlord_id <> t.tenant_id
     AND t.landlord_id <> ${realtor}
     AND t.tenant_id <> ${realtor}
     AND o.recorded_by IN (t.landlord_id, t.tenant_id)`
}

/** 특정 중개사($1)의 확인된 거래. $2 는 CONFIRMED_OUTCOMES. */
export const CONFIRMED_TRANSACTION_WHERE = confirmedTransactionWhere('$1', '$2::text[]')

/** 확인된 거래 수. 조건은 CONFIRMED_TRANSACTION_WHERE. */
export const CONFIRMED_TRANSACTIONS_SQL = `
  SELECT COUNT(*)::int AS count
    FROM trust_contract_outcomes o
    JOIN trust_transaction_contexts t ON t.id = o.transaction_id
   WHERE ${CONFIRMED_TRANSACTION_WHERE}`

/**
 * 평가 요약. reviews 는 로그인한 누구나 아무에게나 쓸 수 있어서, 그대로 세면 거래한 적
 * 없는 사람의 평가가 섞인다. 이 중개사가 맡은 "확인된 거래"의 임대인·임차인이 쓴 평가만 센다.
 * 한 사람이 여러 건을 써도 가장 최근 1건만 센다(reviews 는 매물별로 여러 건을 쓸 수 있어서,
 * 한 당사자가 건수를 부풀릴 수 있다). 그래서 평가 건수는 평가한 사람 수다.
 * 한줄평(comment)은 읽지 않는다.
 */
export const CONFIRMED_REVIEWS_SQL = `
  SELECT COUNT(*)::int AS count, AVG(latest.rating)::float8 AS average
    FROM (
      SELECT DISTINCT ON (r.reviewer_id) r.rating
        FROM reviews r
       WHERE r.reviewee_id = $1
         AND r.reviewer_id <> $1
         AND EXISTS (
           SELECT 1
             FROM trust_transaction_contexts t
             JOIN trust_contract_outcomes o ON o.transaction_id = t.id
            WHERE ${CONFIRMED_TRANSACTION_WHERE}
              AND r.reviewer_id IN (t.landlord_id, t.tenant_id)
         )
       ORDER BY r.reviewer_id, r.created_at DESC
    ) latest`

const PUBLIC_PROFILE_SQL = `
  SELECT p.user_id, p.display_name, p.office_name, u.created_at AS joined_at
    FROM broker_public_profiles p
    JOIN users u ON u.id = p.user_id
   WHERE p.slug = $1
     AND p.is_public = TRUE
     AND u.user_type = 'broker'
     AND u.deleted_at IS NULL`

/** 비공개·없음·탈퇴·중개사 아님이면 null. */
export async function getPublicBrokerProfile(slug: string): Promise<PublicBrokerProfile | null> {
  if (!SLUG_PATTERN.test(slug)) return null
  const row = await queryOne<{
    user_id: string
    display_name: string
    office_name: string | null
    joined_at: string | Date
  }>(PUBLIC_PROFILE_SQL, [slug])
  if (!row) return null

  const outcomes = [...CONFIRMED_OUTCOMES]
  const [txn, rev] = await Promise.all([
    queryOne<{ count: number }>(CONFIRMED_TRANSACTIONS_SQL, [row.user_id, outcomes]),
    queryOne<{ count: number; average: number | null }>(CONFIRMED_REVIEWS_SQL, [row.user_id, outcomes]),
  ])

  // 가입 연·월은 한국 시간 기준
  const joined = new Date(new Date(row.joined_at).getTime() + 9 * 60 * 60 * 1000)
  return {
    displayName: row.display_name,
    officeName: row.office_name,
    joinedYear: joined.getUTCFullYear(),
    joinedMonth: joined.getUTCMonth() + 1,
    transactions: summarizeTransactions(Number(txn?.count ?? 0)),
    reviews: summarizeReviews(Number(rev?.count ?? 0), rev?.average == null ? null : Number(rev.average)),
  }
}

// ── 본인 설정 ────────────────────────────────────────────────────────────

// 표시명·사무소명에 연락처를 적어 공개하는 것을 막는다(공개 페이지에 연락처를 두지 않는 원칙).
const EMAIL_LIKE = /[^\s@]+@[^\s@]+/
const PHONE_LIKE = /\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{4}/
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/

function publicText(max: number, min = 0) {
  return z
    .string()
    .trim()
    .min(min, '표시명을 입력해 주세요')
    .max(max, `${max}자 이내로 입력해 주세요`)
    .refine((v) => !CONTROL_CHARS.test(v), '사용할 수 없는 문자가 있습니다')
    .refine((v) => !EMAIL_LIKE.test(v) && !PHONE_LIKE.test(v), '이메일·전화번호는 적을 수 없습니다')
}

export const brokerProfileUpdateSchema = z
  .object({
    isPublic: z.boolean().optional(),
    displayName: publicText(30, 1).optional(),
    officeName: publicText(50).nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, '바꿀 항목이 없습니다')

export type BrokerProfileUpdate = z.infer<typeof brokerProfileUpdateSchema>

export interface OwnBrokerProfile {
  slug: string
  displayName: string
  officeName: string | null
  isPublic: boolean
}

const OWN_FIELDS = `slug, display_name AS "displayName", office_name AS "officeName", is_public AS "isPublic"`

export async function getOwnBrokerProfile(userId: string): Promise<OwnBrokerProfile | null> {
  return queryOne<OwnBrokerProfile>(`SELECT ${OWN_FIELDS} FROM broker_public_profiles WHERE user_id = $1`, [userId])
}

export class MissingDisplayNameError extends Error {}

/**
 * 처음 저장할 때 slug를 만든다. 표시명 없이는 만들지 않는다.
 * 넘어오지 않은 항목은 기존 값을 유지한다.
 */
export async function saveOwnBrokerProfile(userId: string, update: BrokerProfileUpdate): Promise<OwnBrokerProfile> {
  const officeName = update.officeName === undefined ? undefined : update.officeName || null

  const updateExisting = async (): Promise<OwnBrokerProfile | undefined> => {
    const rows = await query<OwnBrokerProfile>(
      `UPDATE broker_public_profiles
          SET display_name = COALESCE($2, display_name),
              office_name = CASE WHEN $3::boolean THEN $4 ELSE office_name END,
              is_public = COALESCE($5, is_public),
              updated_at = NOW()
        WHERE user_id = $1
        RETURNING ${OWN_FIELDS}`,
      [userId, update.displayName ?? null, officeName !== undefined, officeName ?? null, update.isPublic ?? null]
    )
    return rows[0]
  }

  const updated = await updateExisting()
  if (updated) return updated

  if (!update.displayName) throw new MissingDisplayNameError()

  // user_id 충돌(동시에 처음 저장)이면 기존 행을 갱신하고,
  // slug 충돌(80비트라 사실상 없음)이면 새로 뽑는다.
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows = await query<OwnBrokerProfile>(
      `INSERT INTO broker_public_profiles (user_id, slug, display_name, office_name, is_public)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING
       RETURNING ${OWN_FIELDS}`,
      [userId, generateSlug(), update.displayName, officeName ?? null, update.isPublic ?? false]
    )
    if (rows[0]) return rows[0]
    const raced = await updateExisting()
    if (raced) return raced
  }
  throw new Error('공개 프로필 주소를 만들지 못했습니다')
}
