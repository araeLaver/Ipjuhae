// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('@/components/layout/header', () => ({ Header: () => null }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

import LandlordProfilePage from '@/app/landlord/profile/page'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('집주인 프로필에서 알림 설정 화면으로 갈 수 있다', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    profile: { name: '집주인', phone: null, property_count: 0, property_regions: [], created_at: '2026-01-01T00:00:00Z' },
  }))))
  render(<LandlordProfilePage />)

  const link = await screen.findByRole('link', { name: /알림 설정/ })
  expect(link.getAttribute('href')).toBe('/settings/notifications')
})
