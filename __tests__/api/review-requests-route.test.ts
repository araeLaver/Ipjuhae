import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { dispatchReviewRequests, loadReviewRequest, saveRequestedReviews, getCurrentUser, notFound, redirect } = vi.hoisted(() => ({
  dispatchReviewRequests: vi.fn(),
  loadReviewRequest: vi.fn(),
  saveRequestedReviews: vi.fn(),
  getCurrentUser: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('notFound')
  }),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`)
  }),
}))
vi.mock('@/lib/review-requests', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/review-requests')>()),
  dispatchReviewRequests,
  loadReviewRequest,
  saveRequestedReviews,
}))
vi.mock('@/lib/db', () => ({ query: vi.fn(), queryOne: vi.fn(), transaction: vi.fn() }))
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn() }))
vi.mock('@/lib/auth', () => ({ getCurrentUser }))
vi.mock('next/navigation', () => ({ notFound, redirect }))

import { GET as cronGET } from '@/app/api/cron/review-requests/route'
import { GET as requestGET, POST as requestPOST } from '@/app/api/reviews/request/[token]/route'
import ReviewRequestPage from '@/app/reviews/request/[token]/page'
import { generateToken } from '@/lib/review-requests'

const TOKEN = generateToken()
const USER = { id: '22222222-2222-4222-8222-222222222222' }
const ctx = { params: Promise.resolve({ token: TOKEN }) }
const okRequest = {
  status: 'ok' as const,
  request: {
    recipientId: USER.id,
    targets: [{ key: 'broker', label: '담당 공인중개사', existing: null }],
    revieweeIds: { broker: '33333333-3333-4333-8333-333333333333' },
  },
}

const cron = (auth?: string) =>
  cronGET(new Request('http://localhost/api/cron/review-requests', { headers: auth ? { authorization: auth } : {} }))
const post = (body: unknown) =>
  requestPOST(
    new Request(`http://localhost/api/reviews/request/${TOKEN}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    ctx
  )

beforeEach(() => {
  vi.resetAllMocks()
  notFound.mockImplementation(() => {
    throw new Error('notFound')
  })
  redirect.mockImplementation((to: string) => {
    throw new Error(`redirect:${to}`)
  })
})
afterEach(() => vi.unstubAllEnvs())

describe('cron 인증과 플래그', () => {
  it('CRON_SECRET 이 없거나 Bearer 가 다르면 401', async () => {
    expect((await cron('Bearer x')).status).toBe(401)
    vi.stubEnv('CRON_SECRET', 'sekret')
    expect((await cron()).status).toBe(401)
    expect((await cron('sekret')).status).toBe(401)
    expect((await cron('Bearer wrong')).status).toBe(401)
    expect(dispatchReviewRequests).not.toHaveBeenCalled()
  })

  it('플래그가 꺼져 있으면 {enabled:false} 이고 보내지 않는다', async () => {
    vi.stubEnv('CRON_SECRET', 'sekret')
    const res = await cron('Bearer sekret')
    expect(await res.json()).toEqual({ ok: true, enabled: false })
    expect(dispatchReviewRequests).not.toHaveBeenCalled()
  })

  it('켜져 있으면 보내고 결과를 돌려준다, 실패하면 503', async () => {
    vi.stubEnv('CRON_SECRET', 'sekret')
    vi.stubEnv('REVIEW_REQUESTS_ENABLED', 'true')
    vi.stubEnv('NEXT_PUBLIC_BASE_URL', 'https://www.example.test')
    dispatchReviewRequests.mockResolvedValueOnce({ transactions: 1, due: 2, sent: 2, failed: 0 })
    const res = await cron('Bearer sekret')
    expect(await res.json()).toEqual({ ok: true, transactions: 1, due: 2, sent: 2, failed: 0 })
    expect(dispatchReviewRequests).toHaveBeenCalledWith('https://www.example.test')
    dispatchReviewRequests.mockRejectedValueOnce(new Error('db down'))
    expect((await cron('Bearer sekret')).status).toBe(503)
  })
})

describe('플래그가 꺼지면 평가 화면·API는 404', () => {
  it('API GET·POST 404, 로그인 확인 전에 막는다', async () => {
    getCurrentUser.mockResolvedValue(USER)
    expect((await requestGET(new Request('http://localhost'), ctx)).status).toBe(404)
    expect((await post({ reviews: [{ target: 'broker', rating: 5 }] })).status).toBe(404)
    expect(getCurrentUser).not.toHaveBeenCalled()
    expect(saveRequestedReviews).not.toHaveBeenCalled()
  })

  it('화면은 notFound', async () => {
    await expect(ReviewRequestPage({ params: Promise.resolve({ token: TOKEN }) })).rejects.toThrow('notFound')
  })
})

describe('토큰 소유자 검사', () => {
  beforeEach(() => vi.stubEnv('REVIEW_REQUESTS_ENABLED', 'true'))

  it('로그인 안 했으면 API 401, 화면은 로그인으로 보낸 뒤 돌아온다', async () => {
    getCurrentUser.mockResolvedValue(null)
    expect((await post({ reviews: [{ target: 'broker', rating: 5 }] })).status).toBe(401)
    await expect(ReviewRequestPage({ params: Promise.resolve({ token: TOKEN }) })).rejects.toThrow(
      `redirect:/login?redirect=${encodeURIComponent(`/reviews/request/${TOKEN}`)}`
    )
  })

  it('다른 사람의 토큰이면 API 403·저장 안 함, 화면은 notFound', async () => {
    getCurrentUser.mockResolvedValue(USER)
    loadReviewRequest.mockResolvedValue({ status: 'forbidden' })
    expect((await post({ reviews: [{ target: 'broker', rating: 5 }] })).status).toBe(403)
    expect((await requestGET(new Request('http://localhost'), ctx)).status).toBe(403)
    expect(saveRequestedReviews).not.toHaveBeenCalled()
    await expect(ReviewRequestPage({ params: Promise.resolve({ token: TOKEN }) })).rejects.toThrow('notFound')
    expect(loadReviewRequest).toHaveBeenCalledWith(TOKEN, USER.id)
  })

  it('없는 토큰은 404', async () => {
    getCurrentUser.mockResolvedValue(USER)
    loadReviewRequest.mockResolvedValue({ status: 'not_found' })
    expect((await post({ reviews: [{ target: 'broker', rating: 5 }] })).status).toBe(404)
  })

  it('본인이면 저장하고, GET 응답에는 상대방 사용자 ID가 없다', async () => {
    getCurrentUser.mockResolvedValue(USER)
    loadReviewRequest.mockResolvedValue(okRequest)
    saveRequestedReviews.mockResolvedValue(1)
    const res = await post({ reviews: [{ target: 'broker', rating: 5, comment: '좋았어요' }] })
    expect(res.status).toBe(200)
    expect(saveRequestedReviews).toHaveBeenCalledWith(okRequest.request, {
      reviews: [{ target: 'broker', rating: 5, comment: '좋았어요' }],
    })
    const body = await (await requestGET(new Request('http://localhost'), ctx)).json()
    expect(body).toEqual({ targets: okRequest.request.targets })
    expect(JSON.stringify(body)).not.toContain('33333333')
  })

  it('잘못된 입력은 400이고 저장하지 않는다', async () => {
    getCurrentUser.mockResolvedValue(USER)
    loadReviewRequest.mockResolvedValue(okRequest)
    expect((await post({ reviews: [{ target: 'broker', rating: 9 }] })).status).toBe(400)
    expect(saveRequestedReviews).not.toHaveBeenCalled()
  })
})
