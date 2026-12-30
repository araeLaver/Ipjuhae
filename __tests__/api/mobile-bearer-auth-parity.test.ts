import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
  headers: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  query: vi.fn(),
  queryOne: vi.fn(),
  transaction: vi.fn(),
}))

vi.mock('@/lib/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth')>()
  return {
    ...actual,
    verifyTokenAllowed: vi.fn(),
  }
})

vi.mock('@/lib/logger', () => ({
  logger: { error: vi.fn(), info: vi.fn() },
}))

import { cookies, headers } from 'next/headers'
import { getRequestToken, verifyTokenAllowed } from '@/lib/auth'
import { query } from '@/lib/db'
import { GET as getConversations } from '@/app/api/messages/conversations/route'
import { GET as getUnreadMessages } from '@/app/api/messages/unread/route'
import { PUT as putPushToken } from '@/app/api/notifications/push-token/route'
import { GET as getNotifications } from '@/app/api/notifications/route'
import { GET as getLandlordStats } from '@/app/api/landlord/stats/route'
import { GET as getLandlordProperties } from '@/app/api/landlord/properties/route'

const userId = '11111111-1111-4111-8111-111111111111'

function listRouteFiles(dir: string): string[] {
  const entries = readdirSync(dir)
  const files: string[] = []
  for (const entry of entries) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      files.push(...listRouteFiles(full))
    } else if (entry.endsWith('.ts')) {
      files.push(full)
    }
  }
  return files
}

describe('Mobile Bearer auth parity across all API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Simulate iOS NSURLSession dropping manual Cookie header: no auth_token cookie at all.
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn(() => undefined),
    } as never)
    vi.mocked(headers).mockResolvedValue(new Headers() as never)
    vi.mocked(verifyTokenAllowed).mockResolvedValue({ userId, userType: 'landlord' } as never)
  })

  it('no API route under app/api reads auth_token cookie directly without getRequestToken', () => {
    const apiDir = join(process.cwd(), 'app', 'api')
    const offenders = listRouteFiles(apiDir).filter((file) => {
      const content = readFileSync(file, 'utf8')
      return /cookieStore\.get\(\s*['"]auth_token['"]\s*\)/.test(content)
    })
    expect(offenders).toEqual([])
  })

  it('getRequestToken prefers fresh Authorization Bearer token over a stale auth_token cookie', async () => {
    vi.mocked(cookies).mockResolvedValue({
      get: vi.fn((name: string) =>
        name === 'auth_token' ? { value: 'stale-revoked-cookie-token' } : undefined
      ),
    } as never)

    const req = new Request('https://www.ipjuhae.com/api/messages/conversations', {
      headers: { Authorization: 'Bearer fresh-mobile-token' },
    })

    expect(await getRequestToken(req)).toBe('fresh-mobile-token')
  })

  it('GET /api/messages/conversations authenticates with Bearer header alone (no cookie)', async () => {
    vi.mocked(query).mockResolvedValueOnce([]).mockResolvedValueOnce([{ total: '0' }])

    const req = new Request('https://www.ipjuhae.com/api/messages/conversations', {
      headers: { Authorization: 'Bearer mobile-ios-token', 'x-mobile-client': 'true' },
    })
    const res = await getConversations(req)

    expect(res.status).toBe(200)
    expect(verifyTokenAllowed).toHaveBeenCalledWith('mobile-ios-token')
  })

  it('GET /api/messages/unread authenticates with Bearer header alone (no cookie)', async () => {
    vi.mocked(query).mockResolvedValueOnce([{ unread_count: '3' }])

    const req = new Request('https://www.ipjuhae.com/api/messages/unread', {
      headers: { Authorization: 'Bearer mobile-ios-token' },
    })
    const res = await getUnreadMessages(req)
    const data = await res.json()

    expect(res.status).toBe(200)
    expect(data.unreadCount).toBe(3)
    expect(verifyTokenAllowed).toHaveBeenCalledWith('mobile-ios-token')
  })

  it('PUT /api/notifications/push-token authenticates with Bearer header alone (no cookie)', async () => {
    vi.mocked(query).mockResolvedValueOnce([])

    const req = new Request('https://www.ipjuhae.com/api/notifications/push-token', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer mobile-ios-token',
        'x-mobile-client': 'true',
      },
      body: JSON.stringify({ token: 'ExponentPushToken[ios-test-123]', platform: 'ios' }),
    })
    const res = await putPushToken(req)

    expect(res.status).toBe(200)
    expect(verifyTokenAllowed).toHaveBeenCalledWith('mobile-ios-token')
  })

  it('GET /api/notifications authenticates with Bearer header alone (no cookie)', async () => {
    vi.mocked(query).mockResolvedValueOnce([]).mockResolvedValueOnce([{ total: '0', unread: '0' }])

    const req = new Request('https://www.ipjuhae.com/api/notifications', {
      headers: { Authorization: 'Bearer mobile-ios-token' },
    })
    const res = await getNotifications(req)

    expect(res.status).toBe(200)
    expect(verifyTokenAllowed).toHaveBeenCalledWith('mobile-ios-token')
  })

  it('GET /api/landlord/stats and /api/landlord/properties authenticate with Bearer header alone', async () => {
    vi.mocked(query)
      .mockResolvedValueOnce([{ user_type: 'landlord' }])
      .mockResolvedValueOnce([
        {
          total_properties: '0',
          available_count: '0',
          reserved_count: '0',
          rented_count: '0',
          total_views: '0',
        },
      ])
      .mockResolvedValueOnce([{ total_favorites: '0' }])
      .mockResolvedValueOnce([{ unread_count: '0', total_conversations: '0' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])

    const statsRes = await getLandlordStats(
      new Request('https://www.ipjuhae.com/api/landlord/stats', {
        headers: { Authorization: 'Bearer mobile-ios-token' },
      })
    )
    expect(statsRes.status).toBe(200)

    vi.mocked(query)
      .mockResolvedValueOnce([{ user_type: 'landlord' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ total: '0' }])

    const propsRes = await getLandlordProperties(
      new Request('https://www.ipjuhae.com/api/landlord/properties', {
        headers: { Authorization: 'Bearer mobile-ios-token' },
      })
    )
    expect(propsRes.status).toBe(200)
  })
})
