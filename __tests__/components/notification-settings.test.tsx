// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@/components/layout/header', () => ({ Header: () => null }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }))
vi.mock('@/lib/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth')>()
  return { ...actual, verifyTokenAllowed: async () => ({ userId: 'u1' }) }
})
vi.mock('@/lib/db', () => ({ query: vi.fn(async () => []), queryOne: vi.fn() }))

import { GET } from '@/app/api/notifications/preferences/route'
import NotificationSettingsPage, { metadata } from '@/app/settings/notifications/page'

const ALL_ON = {
  new_message: true,
  reference_request: true,
  reference_completed: true,
  verification_approved: true,
  verification_rejected: true,
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

/** GET은 설정을 돌려주고 PUT은 넘겨받은 동작을 한다. */
function stubFetch(onPut: () => Promise<Response>, preferences: Record<string, boolean> = ALL_ON) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'PUT' ? onPut() : json({ preferences }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const findSwitch = (name: string) => screen.findByRole('switch', { name })
const isOn = (name: string) => screen.getByRole('switch', { name }).getAttribute('aria-checked') === 'true'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('알림 설정 화면', () => {
  it('검색에 노출하지 않는다', () => {
    expect(metadata.robots).toEqual({ index: false, follow: false })
  })

  it('실제 설정 API가 돌려주는 종류와 같은 수의 항목을 보여준다', async () => {
    const response = await GET(new Request('http://localhost:3000/api/notifications/preferences'))
    const { preferences } = await response.clone().json()
    vi.stubGlobal('fetch', vi.fn(async () => response))
    render(<NotificationSettingsPage />)

    await findSwitch('새 메시지')
    expect(Object.keys(preferences).sort()).toEqual(Object.keys(ALL_ON).sort())
    expect(screen.getAllByRole('switch')).toHaveLength(Object.keys(preferences).length)
  })

  it('저장된 값을 보여주고, 누른 항목만 저장한다', async () => {
    const fetchMock = stubFetch(async () => json({ success: true }), { ...ALL_ON, reference_completed: false })
    render(<NotificationSettingsPage />)

    fireEvent.click(await findSwitch('새 메시지'))

    await waitFor(() =>
      expect(screen.getByRole('switch', { name: '새 메시지' }).getAttribute('aria-disabled')).toBe('false'),
    )
    expect(isOn('새 메시지')).toBe(false)
    expect(isOn('추천서 도착')).toBe(false)
    expect(isOn('서류 인증 완료')).toBe(true)
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ preferences: { new_message: false } })
  })

  it('비로그인이면 로그인 후 이 화면으로 돌아오는 링크를 준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: '로그인이 필요합니다' }, 401)))
    render(<NotificationSettingsPage />)

    const link = await screen.findByRole('link', { name: '로그인하기' })
    const url = new URL(link.getAttribute('href')!, 'https://example.test')
    expect(url.pathname).toBe('/login')
    expect(url.searchParams.get('redirect')).toBe('/settings/notifications')
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it.each([
    ['서버 오류', () => json({ error: 'x' }, 500)],
    ['값이 빠진 응답', () => json({ preferences: {} })],
  ])('불러오기 실패(%s)면 토글 대신 오류를 보이고, 다시 시도하면 복구된다', async (_name, failure) => {
    const fetchMock = vi.fn(async () => json({ preferences: ALL_ON }))
    fetchMock.mockImplementationOnce(async () => failure())
    vi.stubGlobal('fetch', fetchMock)
    render(<NotificationSettingsPage />)

    await screen.findByText('알림 설정을 불러오지 못했어요.')
    expect(screen.queryByRole('switch')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await findSwitch('새 메시지')).toBeTruthy()
  })

  it.each([
    ['서버 오류', async () => json({ error: 'x' }, 500)],
    ['연결 끊김', async () => { throw new TypeError('Failed to fetch') }],
  ])('저장 실패(%s)면 토글을 원래 값으로 돌리고 알린다', async (_name, onPut) => {
    let fail: () => void = () => {}
    const gate = new Promise<void>((resolve) => { fail = resolve })
    stubFetch(async () => { await gate; return onPut() })
    render(<NotificationSettingsPage />)

    fireEvent.click(await findSwitch('새 메시지'))
    expect(isOn('새 메시지')).toBe(false)

    fail()
    await screen.findByText('저장하지 못했어요. 다시 시도해 주세요.')
    expect(isOn('새 메시지')).toBe(true)
  })

  it('한 항목의 저장 실패가 다른 항목의 저장 결과를 되돌리지 않는다', async () => {
    let fail: () => void = () => {}
    const gate = new Promise<void>((resolve) => { fail = resolve })
    const responses = [
      async () => { await gate; return json({}, 500) },
      async () => json({ success: true }),
    ]
    stubFetch(() => responses.shift()!())
    render(<NotificationSettingsPage />)

    fireEvent.click(await findSwitch('새 메시지'))
    fireEvent.click(screen.getByRole('switch', { name: '추천서 도착' }))
    fail()

    await screen.findByText('저장하지 못했어요. 다시 시도해 주세요.')
    expect(isOn('새 메시지')).toBe(true)
    expect(isOn('추천서 도착')).toBe(false)
  })

  it('저장하다 로그인이 풀리면 로그인 안내로 바꾼다', async () => {
    stubFetch(async () => json({ error: 'x' }, 401))
    render(<NotificationSettingsPage />)

    fireEvent.click(await findSwitch('새 메시지'))
    expect(await screen.findByRole('link', { name: '로그인하기' })).toBeTruthy()
  })
})
