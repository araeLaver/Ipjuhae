import { NextRequest } from 'next/server'
import { describe, expect, it, vi, beforeEach } from 'vitest'

import { GET } from '@/app/api/auth/magic-link/route'
import { generateToken, setAuthCookie } from '@/lib/auth'
import { query, queryOne } from '@/lib/db'

const { trackServer } = vi.hoisted(() => ({ trackServer: vi.fn() }))
vi.mock('@/lib/analytics', () => ({ trackServer }))
vi.mock('@/lib/db', () => ({
  queryOne: vi.fn(),
  query: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth')>()
  return {
    ...actual,
    generateToken: vi.fn(),
    setAuthCookie: vi.fn(),
  }
})

function mockTokenRequest(token: string): NextRequest {
  return new NextRequest(`http://localhost/api/auth/magic-link?token=${token}`)
}

describe('GET /api/auth/magic-link', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('redirects tenant users to /profile', async () => {
    const magicToken = { token: 't1', email: 'tenant@example.com', used: false, expires_at: new Date(Date.now() + 10 * 60 * 1000) }
    const user = { id: 'u1', user_type: 'tenant' }

    vi.mocked(queryOne).mockResolvedValueOnce(magicToken)
    vi.mocked(queryOne).mockResolvedValueOnce(user)
    vi.mocked(query).mockResolvedValueOnce([])
    vi.mocked(generateToken).mockReturnValue('jwt-token')
    vi.mocked(setAuthCookie).mockResolvedValue(undefined)

    const res = await GET(mockTokenRequest('t1'))

    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location') ?? '').pathname).toBe('/profile')
    expect(generateToken).toHaveBeenCalledWith('u1', 'tenant')
  })

  it('redirects landlord users to /landlord', async () => {
    const magicToken = { token: 't2', email: 'landlord@example.com', used: false, expires_at: new Date(Date.now() + 10 * 60 * 1000) }
    const user = { id: 'u2', user_type: 'landlord' }

    vi.mocked(queryOne).mockResolvedValueOnce(magicToken)
    vi.mocked(queryOne).mockResolvedValueOnce(user)
    vi.mocked(query).mockResolvedValueOnce([])
    vi.mocked(generateToken).mockReturnValue('jwt-token')
    vi.mocked(setAuthCookie).mockResolvedValue(undefined)

    const res = await GET(mockTokenRequest('t2'))

    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location') ?? '').pathname).toBe('/landlord')
    expect(setAuthCookie).toHaveBeenCalledOnce()
  })

  it('링크의 redirect 가 내부 경로면 그리로, 외부 주소면 무시한다', async () => {
    for (const [redirect, want] of [['/check?from=home', '/check?from=home'], ['//evil.example', '/profile']]) {
      vi.mocked(queryOne).mockResolvedValueOnce({ id: 9, token: 't', email: 'a@b.c', expires_at: new Date(Date.now() + 60000), used: false })
      vi.mocked(queryOne).mockResolvedValueOnce({ id: 'u9', email: 'a@b.c', user_type: 'tenant' })
      vi.mocked(query).mockResolvedValueOnce([])
      vi.mocked(generateToken).mockReturnValue('jwt-token')
      vi.mocked(setAuthCookie).mockResolvedValue(undefined)
      // 운영 서버 뒤에서는 요청 주소가 내부 주소로 들어온다. 응답은 공개 주소여야 한다.
      vi.stubEnv('NEXT_PUBLIC_BASE_URL', 'https://www.example.test')
      const req = new NextRequest(`https://0.0.0.0:8000/api/auth/magic-link?token=t&redirect=${encodeURIComponent(redirect)}`)
      const res = await GET(req)
      vi.unstubAllEnvs()
      const location = new URL(res.headers.get('location')!)
      expect(location.origin).toBe('https://www.example.test')
      expect(location.pathname + location.search).toBe(want)
    }
  })

  it('만료된 링크는 이유와 돌아갈 경로를 들고 /login 으로 간다', async () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.example.test')
    vi.mocked(queryOne).mockResolvedValueOnce({ id: 1, token: 't', email: 'a@b.c', expires_at: new Date(Date.now() - 1000), used: false })
    const res = await GET(new NextRequest('https://0.0.0.0:8000/api/auth/magic-link?token=t&redirect=%2Fcheck'))
    vi.unstubAllEnvs()
    const location = new URL(res.headers.get('location')!)
    expect(location.origin).toBe('https://app.example.test')
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('error')).toBe('magic_token_expired')
    expect(location.searchParams.get('redirect')).toBe('/check')
  })

  it('처음 온 이메일이면 계정을 만들고 가입을 기록한다(이메일은 담지 않음)', async () => {
    trackServer.mockReset()
    trackServer.mockResolvedValue(undefined)
    vi.mocked(queryOne).mockResolvedValueOnce({ id: 2, token: 't', email: 'new@b.c', expires_at: new Date(Date.now() + 60000), used: false })
    vi.mocked(queryOne).mockResolvedValueOnce(null)
    vi.mocked(query).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 'u-new', email: 'new@b.c', user_type: 'tenant' }])
    vi.mocked(generateToken).mockReturnValue('jwt-token')
    vi.mocked(setAuthCookie).mockResolvedValue(undefined)
    await GET(mockTokenRequest('t'))
    expect(trackServer).toHaveBeenCalledWith('user_signup', { userId: 'u-new', properties: { method: 'magic_link' } })
  })
})

