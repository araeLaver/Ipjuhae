import { beforeEach, describe, expect, it, vi } from 'vitest'

const { query, queryOne, transaction, sendEmail, clientQuery } = vi.hoisted(() => ({
  query: vi.fn(),
  queryOne: vi.fn(),
  transaction: vi.fn(),
  sendEmail: vi.fn(),
  clientQuery: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ query, queryOne, transaction }))
vi.mock('@/lib/email', () => ({ sendEmail }))

import { CONFIRMED_TRANSACTION_WHERE, confirmedTransactionWhere } from '@/lib/broker-profiles'
import {
  BATCH,
  CANDIDATE_TRANSACTIONS_SQL,
  generateToken,
  INSERT_REQUESTS_SQL,
  INSERT_REVIEW_SQL,
  loadReviewRequest,
  MARK_SENT_SQL,
  REQUEST_BY_TOKEN_SQL,
  reviewRequestEmail,
  saveRequestedReviews,
  sendPendingRequests,
  createPendingRequests,
  submitSchema,
  TOKEN_PATTERN,
  UNSENT_SQL,
  UPDATE_REVIEW_SQL,
  WINDOW_DAYS,
} from '@/lib/review-requests'

const LANDLORD = '11111111-1111-4111-8111-111111111111'
const TENANT = '22222222-2222-4222-8222-222222222222'
const BROKER = '33333333-3333-4333-8333-333333333333'
const OTHER = '44444444-4444-4444-8444-444444444444'
const TOKEN = generateToken()

beforeEach(() => {
  vi.resetAllMocks()
  transaction.mockImplementation(async (fn: (c: { query: typeof clientQuery }) => unknown) => fn({ query: clientQuery }))
})

describe('확인된 거래 조건 재사용', () => {
  it('중개사 프로필의 조건 문자열은 그대로다', () => {
    expect(CONFIRMED_TRANSACTION_WHERE).toBe(confirmedTransactionWhere('$1', '$2::text[]'))
    expect(CONFIRMED_TRANSACTION_WHERE).toContain('t.realtor_id = $1')
    expect(CONFIRMED_TRANSACTION_WHERE).toContain('o.recorded_by IN (t.landlord_id, t.tenant_id)')
  })

  it('대상 선정·발송·화면 모두 같은 조건(중개사 자리만 t.realtor_id)을 쓴다', () => {
    const where = confirmedTransactionWhere('t.realtor_id', '$1::text[]')
    for (const sql of [CANDIDATE_TRANSACTIONS_SQL, UNSENT_SQL, REQUEST_BY_TOKEN_SQL]) expect(sql).toContain(where)
    for (const sql of [CANDIDATE_TRANSACTIONS_SQL, UNSENT_SQL]) {
      expect(sql).toContain('o.occurred_at > NOW() - make_interval(days => $2::int)')
      expect(sql).toContain('o.occurred_at <= NOW()')
    }
    expect(WINDOW_DAYS).toBe(30)
  })
})

describe('대상 선정(1단계)', () => {
  it('거래마다 임대인·임차인 두 행을 만들고, 이미 있으면 건드리지 않는다(1인 1회)', async () => {
    query.mockImplementation(async (sql: string) =>
      sql === CANDIDATE_TRANSACTIONS_SQL ? [{ id: 'tx-1', landlord_id: LANDLORD, tenant_id: TENANT }] : []
    )
    expect(await createPendingRequests()).toBe(1)

    const [candSql, candParams] = query.mock.calls[0]
    expect(candSql).toBe(CANDIDATE_TRANSACTIONS_SQL)
    expect(candParams).toEqual([['completed', 'renewed'], 30, '00000000-0000-0000-0000-000000000000', BATCH])

    const [insSql, [txIds, recipients, tokens]] = query.mock.calls[1]
    expect(insSql).toBe(INSERT_REQUESTS_SQL)
    expect(insSql).toContain('ON CONFLICT (transaction_id, recipient_id) DO NOTHING')
    expect(txIds).toEqual(['tx-1', 'tx-1'])
    expect(recipients).toEqual([LANDLORD, TENANT])
    expect(new Set(tokens).size).toBe(2)
    for (const t of tokens) expect(t).toMatch(TOKEN_PATTERN)
  })

  it('탈퇴했거나 이메일이 없는 사람은 행을 만들지 않고, 보낼 때도 다시 거른다', () => {
    for (const sql of [INSERT_REQUESTS_SQL, UNSENT_SQL]) {
      expect(sql).toContain('u.deleted_at IS NULL')
      expect(sql).toContain("btrim(u.email) <> ''")
    }
    expect(UNSENT_SQL).toContain('rr.sent_at IS NULL')
    expect(UNSENT_SQL).toContain('rr.recipient_id IN (t.landlord_id, t.tenant_id)')
  })

  it('배치보다 많으면 거래 id 다음부터 이어 읽는다', async () => {
    const page = (start: number, n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `tx-${String(start + i).padStart(4, '0')}`, landlord_id: LANDLORD, tenant_id: TENANT }))
    const pages = [page(0, BATCH), page(BATCH, 2)]
    query.mockImplementation(async (sql: string) => (sql === CANDIDATE_TRANSACTIONS_SQL ? pages.shift() ?? [] : []))
    expect(await createPendingRequests()).toBe(BATCH + 2)
    const cands = query.mock.calls.filter(([sql]) => sql === CANDIDATE_TRANSACTIONS_SQL)
    expect(cands).toHaveLength(2)
    expect(cands[1][1][2]).toBe(`tx-${String(BATCH - 1).padStart(4, '0')}`)
  })
})

describe('발송(2단계)', () => {
  it('성공한 행만 sent_at 을 채우고, 실패한 행은 남겨 다음 실행에 다시 보낸다', async () => {
    query.mockImplementation(async (sql: string) =>
      sql === UNSENT_SQL
        ? [
            { id: 'rr-1', token: 'tok1', email: 'a@b.co' },
            { id: 'rr-2', token: 'tok2', email: 'c@d.co' },
            { id: 'rr-3', token: 'tok3', email: 'e@f.co' },
          ]
        : []
    )
    sendEmail
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false })
      .mockRejectedValueOnce(new Error('down'))

    expect(await sendPendingRequests('https://www.example.test')).toEqual({ due: 3, sent: 1, failed: 2 })
    const marks = query.mock.calls.filter(([sql]) => sql === MARK_SENT_SQL)
    expect(marks.map(([, p]) => p)).toEqual([['rr-1']])
    expect(sendEmail.mock.calls.map(([o]) => o.idempotencyKey)).toEqual([
      'review-request-rr-1',
      'review-request-rr-2',
      'review-request-rr-3',
    ])
    expect(sendEmail.mock.calls[0][0].text).toContain('https://www.example.test/reviews/request/tok1')
  })

  it('배치를 넘어도 끝까지 읽고, 실패한 행을 같은 실행에서 다시 읽지 않는다', async () => {
    const page = (start: number, n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `rr-${String(start + i).padStart(4, '0')}`, token: 't', email: 'x@y.co' }))
    const pages = [page(0, BATCH), page(BATCH, 1)]
    query.mockImplementation(async (sql: string) => (sql === UNSENT_SQL ? pages.shift() ?? [] : []))
    sendEmail.mockResolvedValue({ success: false })
    expect(await sendPendingRequests('https://www.example.test')).toEqual({ due: BATCH + 1, sent: 0, failed: BATCH + 1 })
    const reads = query.mock.calls.filter(([sql]) => sql === UNSENT_SQL)
    expect(reads).toHaveLength(2)
    expect(reads[1][1][2]).toBe(`rr-${String(BATCH - 1).padStart(4, '0')}`)
  })
})

describe('메일 내용', () => {
  it('링크·수신 거부 안내는 있고 이름·주소·금액 자리는 없다', () => {
    const mail = reviewRequestEmail('https://www.example.test', TOKEN)
    expect(mail.text).toContain(`/reviews/request/${TOKEN}`)
    expect(mail.text).toContain('최근 입주해에 기록된 계약이 마무리됐습니다')
    expect(mail.text).toContain('받고 싶지 않으면')
    for (const s of [mail.subject, mail.text, mail.html]) expect(s).not.toMatch(/님|주소|보증금|월세|만원|원\b/)
  })
})

describe('평가 화면: 토큰 소유자', () => {
  const tokenRow = { recipient_id: TENANT, landlord_id: LANDLORD, tenant_id: TENANT, realtor_id: BROKER }

  it('형식이 틀린 토큰은 DB를 건드리지 않는다', async () => {
    expect(await loadReviewRequest("x' OR 1=1", TENANT)).toEqual({ status: 'not_found' })
    expect(queryOne).not.toHaveBeenCalled()
  })

  it('없거나 확인된 거래가 아니면 not_found, 다른 사람이면 forbidden', async () => {
    queryOne.mockResolvedValueOnce(null)
    expect(await loadReviewRequest(TOKEN, TENANT)).toEqual({ status: 'not_found' })
    queryOne.mockResolvedValueOnce(tokenRow)
    expect(await loadReviewRequest(TOKEN, OTHER)).toEqual({ status: 'forbidden' })
    expect(queryOne.mock.calls[0][1]).toEqual([['completed', 'renewed'], TOKEN])
  })

  it('임차인에게는 거래 상대(임대인)와 담당 중개사를 역할로만 보여 준다', async () => {
    queryOne.mockResolvedValueOnce(tokenRow)
    query
      .mockResolvedValueOnce([{ id: LANDLORD }, { id: BROKER }])
      .mockResolvedValueOnce([{ reviewee_id: BROKER, rating: 4, comment: '친절' }])
    const result = await loadReviewRequest(TOKEN, TENANT)
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.request.targets).toEqual([
      { key: 'counterpart', label: '거래 상대(임대인)', existing: null },
      { key: 'broker', label: '담당 공인중개사', existing: { rating: 4, comment: '친절' } },
    ])
    expect(JSON.stringify(result.request.targets)).not.toContain(LANDLORD)
    expect(result.request.revieweeIds).toEqual({ counterpart: LANDLORD, broker: BROKER })
  })

  it('탈퇴한 상대는 대상에서 빠진다', async () => {
    queryOne.mockResolvedValueOnce({ ...tokenRow, recipient_id: LANDLORD })
    query.mockResolvedValueOnce([{ id: BROKER }]).mockResolvedValueOnce([])
    const result = await loadReviewRequest(TOKEN, LANDLORD)
    expect(result.status === 'ok' && result.request.targets.map((t) => t.key)).toEqual(['broker'])
  })
})

describe('평가 저장', () => {
  const request = { recipientId: TENANT, targets: [], revieweeIds: { counterpart: LANDLORD, broker: BROKER } }

  it('같은 쌍(listing_id null)이 있으면 고치고, 없으면 새로 쓴다', async () => {
    clientQuery.mockImplementation(async (sql: string, params: unknown[]) => {
      if (sql === UPDATE_REVIEW_SQL) return { rowCount: params[1] === BROKER ? 1 : 0 }
      return { rowCount: 1 }
    })
    const input = submitSchema.parse({
      reviews: [
        { target: 'counterpart', rating: 5, comment: '  ' },
        { target: 'broker', rating: 3, comment: ' 보통 ' },
      ],
    })
    expect(await saveRequestedReviews(request, input)).toBe(2)
    const inserts = clientQuery.mock.calls.filter(([sql]) => sql === INSERT_REVIEW_SQL)
    expect(inserts.map(([, p]) => p)).toEqual([[TENANT, LANDLORD, 5, null]])
    const updates = clientQuery.mock.calls.filter(([sql]) => sql === UPDATE_REVIEW_SQL)
    expect(updates[1][1]).toEqual([TENANT, BROKER, 3, '보통'])
    expect(UPDATE_REVIEW_SQL).toContain('listing_id IS NULL')
  })

  it('입력 검사: 별점 1~5, 한줄평 200자, 같은 대상 두 번 금지', () => {
    expect(submitSchema.safeParse({ reviews: [{ target: 'broker', rating: 0 }] }).success).toBe(false)
    expect(submitSchema.safeParse({ reviews: [{ target: 'broker', rating: 6 }] }).success).toBe(false)
    expect(submitSchema.safeParse({ reviews: [{ target: 'broker', rating: 5, comment: 'a'.repeat(201) }] }).success).toBe(false)
    expect(submitSchema.safeParse({ reviews: [{ target: 'broker', rating: 5 }, { target: 'broker', rating: 4 }] }).success).toBe(false)
    expect(submitSchema.safeParse({ reviews: [{ target: 'landlord', rating: 5 }] }).success).toBe(false)
    expect(submitSchema.safeParse({ reviews: [] }).success).toBe(false)
  })
})
