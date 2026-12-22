// @vitest-environment jsdom
import React from 'react'
import { render, cleanup, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Header } from '@/components/layout/header'

vi.mock('next/navigation', () => ({ usePathname: () => '/community', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next/link', () => ({ default: ({ children, ...props }: any) => <a {...props}>{children}</a> }))
vi.mock('@/components/layout/theme-toggle', () => ({ ThemeToggle: () => null }))
vi.mock('@/components/notifications/notification-center', () => ({ NotificationCenter: () => null }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const broker = { email: 'broker@example.com', userType: 'broker' as const }
const selector = 'header nav a[href="/settings/broker-profile"]'

test('기능이 켜져 있으면 중개사 메뉴에 공개 프로필 링크가 보인다', async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ profile: null }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const { container } = render(<Header user={broker} />)

  await waitFor(() => expect(container.querySelector(selector)).not.toBeNull())
  expect(container.querySelector(selector)!.textContent).toBe('공개 프로필')
  expect(fetchMock).toHaveBeenCalledWith('/api/broker-profile', expect.anything())
})

test('기능이 꺼져 있으면(404) 링크를 만들지 않는다', async () => {
  const fetchMock = vi.fn(async () => new Response('{}', { status: 404 }))
  vi.stubGlobal('fetch', fetchMock)
  const { container } = render(<Header user={broker} />)

  await waitFor(() => expect(fetchMock).toHaveBeenCalled())
  await new Promise((r) => setTimeout(r, 0))
  expect(container.querySelector(selector)).toBeNull()
})

test('중개사가 아니면 확인 요청도 보내지 않는다', async () => {
  const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  const { container } = render(<Header user={{ email: 'l@example.com', userType: 'landlord' }} />)

  await new Promise((r) => setTimeout(r, 0))
  expect(fetchMock).not.toHaveBeenCalledWith('/api/broker-profile', expect.anything())
  expect(container.querySelector(selector)).toBeNull()
})
