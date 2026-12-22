import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

const { query, queryOne, getCurrentUser, notFound } = vi.hoisted(() => ({
  query: vi.fn(),
  queryOne: vi.fn(),
  getCurrentUser: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('notFound')
  }),
}))
vi.mock('@/lib/db', () => ({ query, queryOne }))
vi.mock('@/lib/auth', () => ({ getCurrentUser }))
vi.mock('next/navigation', () => ({ notFound }))
vi.mock('@/components/layout/header', () => ({ Header: () => null }))

import {
  CONFIRMED_OUTCOMES,
  CONFIRMED_REVIEWS_SQL,
  CONFIRMED_TRANSACTIONS_SQL,
  generateSlug,
  getPublicBrokerProfile,
  isConfirmedOutcome,
  SLUG_PATTERN,
  summarizeReviews,
  summarizeTransactions,
} from '@/lib/broker-profiles'
import { GET, PATCH } from '@/app/api/broker-profile/route'
import BrokerPage from '@/app/brokers/[slug]/page'
import SettingsPage from '@/app/settings/broker-profile/page'

const BROKER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const SLUG = 'abcdefghjkmn2345'

/**
 * SQL 내용을 보고 답하는 mock. 고정 행을 돌려주면 SELECT 목록·WHERE 회귀를 못 잡으므로
 * 공개 조건이 SQL에 있을 때만 행을 준다.
 */
function mockDb(opts: { isPublic?: boolean; txnCount?: number; reviewCount?: number; reviewAvg?: number | null }) {
  queryOne.mockImplementation(async (sql: string, params: unknown[]) => {
    if (sql.includes('FROM broker_public_profiles p')) {
      const guarded =
        sql.includes('p.is_public = TRUE') &&
        sql.includes("u.user_type = 'broker'") &&
        sql.includes('u.deleted_at IS NULL') &&
        params[0] === SLUG
      if (!guarded || !opts.isPublic) return null
      return {
        user_id: BROKER_ID,
        display_name: '김소장',
        office_name: '입주해공인중개사사무소',
        joined_at: '2026-03-31T16:00:00Z', // 한국 시간 4월 1일
        email: 'leak@example.com',
        phone: '010-1234-5678',
      }
    }
    if (sql === CONFIRMED_TRANSACTIONS_SQL) return { count: opts.txnCount ?? 0 }
    if (sql === CONFIRMED_REVIEWS_SQL) return { count: opts.reviewCount ?? 0, average: opts.reviewAvg ?? null }
    throw new Error(`unexpected SQL: ${sql}`)
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  notFound.mockImplementation(() => {
    throw new Error('notFound')
  })
})
afterEach(() => vi.unstubAllEnvs())

describe('집계 기준', () => {
  it('확인된 거래는 completed·renewed만', () => {
    expect([...CONFIRMED_OUTCOMES]).toEqual(['completed', 'renewed'])
    expect(isConfirmedOutcome('completed')).toBe(true)
    expect(isConfirmedOutcome('renewed')).toBe(true)
    for (const o of ['cancelled', 'defaulted', 'disputed', 'ContractSigned', 'MoveInConfirmed']) {
      expect(isConfirmedOutcome(o)).toBe(false)
    }
  })

  it('거래 수는 3건 이상일 때만 보인다', () => {
    expect(summarizeTransactions(0)).toEqual({ shown: false })
    expect(summarizeTransactions(2)).toEqual({ shown: false })
    expect(summarizeTransactions(3)).toEqual({ shown: true, count: 3 })
  })

  it('평가는 3건 이상일 때만, 평균은 소수 첫째 자리', () => {
    expect(summarizeReviews(2, 5)).toEqual({ shown: false })
    expect(summarizeReviews(3, null)).toEqual({ shown: false })
    expect(summarizeReviews(3, 4.666)).toEqual({ shown: true, count: 3, average: 4.7 })
    expect(summarizeReviews(4, 4.25)).toEqual({ shown: true, count: 4, average: 4.3 })
  })

  it('거래 SQL은 이 중개사가 realtor인 거래의 확인된 결과만 센다', () => {
    expect(CONFIRMED_TRANSACTIONS_SQL).toContain('t.realtor_id = $1')
    expect(CONFIRMED_TRANSACTIONS_SQL).toContain('o.outcome = ANY($2::text[])')
    expect(CONFIRMED_TRANSACTIONS_SQL).toContain('JOIN trust_transaction_contexts t ON t.id = o.transaction_id')
  })

  it('중개사 혼자 만들고 기록한 거래는 세지 않는다(당사자 2명 + 당사자 기록)', () => {
    for (const sql of [CONFIRMED_TRANSACTIONS_SQL, CONFIRMED_REVIEWS_SQL]) {
      expect(sql).toContain('t.landlord_id IS NOT NULL')
      expect(sql).toContain('t.tenant_id IS NOT NULL')
      expect(sql).toContain('t.landlord_id <> t.tenant_id')
      expect(sql).toContain('t.landlord_id <> $1')
      expect(sql).toContain('t.tenant_id <> $1')
      expect(sql).toContain('o.recorded_by IN (t.landlord_id, t.tenant_id)')
    }
  })

  it('평가는 한 사람당 가장 최근 1건만 센다', () => {
    expect(CONFIRMED_REVIEWS_SQL).toContain('DISTINCT ON (r.reviewer_id)')
    expect(CONFIRMED_REVIEWS_SQL).toContain('ORDER BY r.reviewer_id, r.created_at DESC')
  })

  it('평가 SQL은 한줄평을 읽지 않고, 확인된 거래 당사자의 평가만 센다', () => {
    expect(CONFIRMED_REVIEWS_SQL).not.toMatch(/comment/)
    expect(CONFIRMED_REVIEWS_SQL).toContain('r.reviewer_id IN (t.landlord_id, t.tenant_id)')
    expect(CONFIRMED_REVIEWS_SQL).toContain('t.realtor_id = $1')
    expect(CONFIRMED_REVIEWS_SQL).toContain('r.reviewer_id <> $1')
  })

  it('slug는 무작위 12자 이상', () => {
    const a = generateSlug()
    const b = generateSlug()
    expect(a).toMatch(SLUG_PATTERN)
    expect(a.length).toBeGreaterThanOrEqual(12)
    expect(a).not.toBe(b)
  })
})

describe('getPublicBrokerProfile', () => {
  it('공개 조건을 통과한 경우만 돌려주고, 연락처·내부 ID는 내보내지 않는다', async () => {
    mockDb({ isPublic: true, txnCount: 5, reviewCount: 3, reviewAvg: 4.333 })
    const p = await getPublicBrokerProfile(SLUG)
    expect(p).toEqual({
      displayName: '김소장',
      officeName: '입주해공인중개사사무소',
      joinedYear: 2026,
      joinedMonth: 4,
      transactions: { shown: true, count: 5 },
      reviews: { shown: true, count: 3, average: 4.3 },
    })
    const counted = queryOne.mock.calls.filter(([sql]) => sql === CONFIRMED_TRANSACTIONS_SQL)
    expect(counted[0][1]).toEqual([BROKER_ID, ['completed', 'renewed']])
  })

  it('3건 미만이면 숫자를 숨긴다', async () => {
    mockDb({ isPublic: true, txnCount: 2, reviewCount: 2, reviewAvg: 1 })
    const p = await getPublicBrokerProfile(SLUG)
    expect(p?.transactions).toEqual({ shown: false })
    expect(p?.reviews).toEqual({ shown: false })
  })

  it('비공개면 null', async () => {
    mockDb({ isPublic: false })
    expect(await getPublicBrokerProfile(SLUG)).toBeNull()
  })

  it('형식이 틀린 slug는 DB를 조회하지 않는다', async () => {
    expect(await getPublicBrokerProfile('short')).toBeNull()
    expect(await getPublicBrokerProfile("abcdefghjkmn' OR 1=1")).toBeNull()
    expect(queryOne).not.toHaveBeenCalled()
  })
})

describe('API 권한', () => {
  const patch = (body: unknown) =>
    PATCH(
      new Request('http://localhost/api/broker-profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    )

  it('플래그가 꺼져 있으면 로그인 여부와 상관없이 404', async () => {
    getCurrentUser.mockResolvedValue({ id: BROKER_ID, user_type: 'broker' })
    expect((await GET()).status).toBe(404)
    expect((await patch({ isPublic: true })).status).toBe(404)
    expect(query).not.toHaveBeenCalled()
  })

  it('비로그인은 401, DB를 건드리지 않는다', async () => {
    vi.stubEnv('BROKER_PROFILES_ENABLED', 'true')
    getCurrentUser.mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
    expect((await patch({ isPublic: true })).status).toBe(401)
    expect(query).not.toHaveBeenCalled()
    expect(queryOne).not.toHaveBeenCalled()
  })

  it('중개사가 아니면 403', async () => {
    vi.stubEnv('BROKER_PROFILES_ENABLED', 'true')
    for (const userType of ['tenant', 'landlord', 'admin']) {
      getCurrentUser.mockResolvedValue({ id: BROKER_ID, user_type: userType })
      expect((await GET()).status).toBe(403)
      expect((await patch({ isPublic: true })).status).toBe(403)
    }
    expect(query).not.toHaveBeenCalled()
  })

  it('중개사는 조회·수정할 수 있다', async () => {
    vi.stubEnv('BROKER_PROFILES_ENABLED', 'true')
    getCurrentUser.mockResolvedValue({ id: BROKER_ID, user_type: 'broker' })
    const row = { slug: SLUG, displayName: '김소장', officeName: null, isPublic: true }
    queryOne.mockResolvedValue({ ...row, isPublic: false })
    query.mockResolvedValue([row])
    expect(await (await GET()).json()).toEqual({ profile: { ...row, isPublic: false } })
    const res = await patch({ isPublic: true })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ profile: row })
    const [sql, params] = query.mock.calls[0]
    expect(sql).toContain('WHERE user_id = $1')
    expect(params[0]).toBe(BROKER_ID)
  })

  it('입력 검증: 연락처·모르는 필드·빈 요청은 400', async () => {
    vi.stubEnv('BROKER_PROFILES_ENABLED', 'true')
    getCurrentUser.mockResolvedValue({ id: BROKER_ID, user_type: 'broker' })
    expect((await patch({ displayName: '김소장 010-1234-5678' })).status).toBe(400)
    expect((await patch({ officeName: 'kim@example.com' })).status).toBe(400)
    expect((await patch({ displayName: '   ' })).status).toBe(400)
    expect((await patch({ slug: 'mine' })).status).toBe(400)
    expect((await patch({ isPublic: 'yes' })).status).toBe(400)
    expect((await patch({})).status).toBe(400)
    expect(query).not.toHaveBeenCalled()
  })

  it('처음 만들 때 표시명이 없으면 400', async () => {
    vi.stubEnv('BROKER_PROFILES_ENABLED', 'true')
    getCurrentUser.mockResolvedValue({ id: BROKER_ID, user_type: 'broker' })
    query.mockResolvedValue([]) // UPDATE 대상 없음 = 아직 프로필 없음
    expect((await patch({ isPublic: true })).status).toBe(400)
    expect(query.mock.calls.some(([sql]) => /INSERT/.test(sql))).toBe(false)
  })
})

describe('공개 페이지', () => {
  const render = (slug = SLUG) => BrokerPage({ params: Promise.resolve({ slug }) })

  it('플래그가 꺼져 있으면 notFound', async () => {
    mockDb({ isPublic: true, txnCount: 5 })
    await expect(render()).rejects.toThrow('notFound')
    expect(queryOne).not.toHaveBeenCalled()
  })

  it('비공개거나 없으면 notFound', async () => {
    vi.stubEnv('BROKER_PROFILES_ENABLED', 'true')
    mockDb({ isPublic: false })
    await expect(render()).rejects.toThrow('notFound')
    await expect(render('nonexistent00000')).rejects.toThrow('notFound')
  })

  it('공개면 표시명·가입 연월을 보이고, 3건 미만 숫자와 연락처는 보이지 않는다', async () => {
    vi.stubEnv('BROKER_PROFILES_ENABLED', 'true')
    mockDb({ isPublic: true, txnCount: 2, reviewCount: 4, reviewAvg: 4.25 })
    const html = renderToStaticMarkup(await render())
    expect(html).toContain('김소장')
    expect(html).toContain('2026년 4월 가입')
    expect(html).toContain('아직 확인된 기록이 적습니다')
    expect(html).not.toContain('2건')
    expect(html).toContain('평균 별점 4.3 · 4건')
    expect(html).not.toContain('leak@example.com')
    expect(html).not.toContain('010-1234-5678')
  })

  it('설정 화면도 플래그가 꺼져 있으면 notFound', () => {
    expect(() => SettingsPage()).toThrow('notFound')
  })
})

describe('결과 기록자', () => {
  it('결과가 바뀌면 기록자도 바뀐다(첫 기록자가 남아 확인 여부가 틀어지지 않게)', async () => {
    const { readFileSync } = await import('fs')
    const src = readFileSync('lib/trust-engine.ts', 'utf8')
    expect(src).toMatch(/ON CONFLICT \(transaction_id\) DO UPDATE SET outcome = EXCLUDED\.outcome, recorded_by = EXCLUDED\.recorded_by/)
  })
})
