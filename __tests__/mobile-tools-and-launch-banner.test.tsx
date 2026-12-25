// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { TextEncoder } from 'node:util'
import {
  TesterBanner,
  PLAY_STORE_URL,
  APP_STORE_URL,
  isPlayStoreLive,
  isAppStoreLive,
} from '@/components/tester-banner'

vi.mock('@/lib/analytics-client', () => ({
  track: vi.fn(),
}))

vi.mock('@/lib/attribution', () => ({
  getAttribution: () => ({}),
}))

let MOBILE_FREE_TOOLS: readonly { id: string; badge: string; title: string; subtitle: string; url: string }[]
let parseIsoDate: (iso: string) => { year: number; month: number; day: number; utcMs: number } | null
let computeLeaseExpiryStatus: (
  expiryIso: string,
  today?: Date,
) => {
  expiryIso: string
  daysUntilExpiry: number
  windowStartIso: string
  windowEndIso: string
  phase: 'before_window' | 'open_now' | 'implicit_renewal' | 'expired'
  badge: string
  headline: string
  detail: string
} | null

beforeAll(async () => {
  class Encoder extends TextEncoder {
    encode(input = '') {
      return new Uint8Array(super.encode(input))
    }
  }
  globalThis.TextEncoder = Encoder as typeof globalThis.TextEncoder
  const { build } = await import('esbuild')

  const built = await build({
    entryPoints: ['mobile/src/lib/lease-tools.ts'],
    bundle: true,
    format: 'cjs',
    write: false,
  })

  const mod: { exports: Record<string, any> } = { exports: {} }
  const run = new Function('exports', 'module', built.outputFiles[0].text)
  run(mod.exports, mod)
  MOBILE_FREE_TOOLS = mod.exports.MOBILE_FREE_TOOLS
  parseIsoDate = mod.exports.parseIsoDate
  computeLeaseExpiryStatus = mod.exports.computeLeaseExpiryStatus
})

afterEach(cleanup)

describe('MOBILE_FREE_TOOLS', () => {
  it('exposes all 8 free tools with valid ipjuhae.com HTTPS URLs and unique IDs', () => {
    expect(MOBILE_FREE_TOOLS).toHaveLength(8)
    const ids = new Set(MOBILE_FREE_TOOLS.map((t) => t.id))
    expect(ids.size).toBe(8)
    for (const tool of MOBILE_FREE_TOOLS) {
      expect(tool.url.startsWith('https://www.ipjuhae.com/')).toBe(true)
      expect(tool.title.length).toBeGreaterThan(0)
      expect(tool.badge.length).toBeGreaterThan(0)
    }
  })
})

describe('computeLeaseExpiryStatus', () => {
  it('rejects malformed or impossible dates', () => {
    expect(parseIsoDate('2027-02-30')).toBeNull()
    expect(parseIsoDate('2027/08/31')).toBeNull()
    expect(computeLeaseExpiryStatus('invalid')).toBeNull()
  })

  it('classifies before_window when more than 6 months remain', () => {
    const today = new Date(2026, 11, 10) // 2026-12-10
    const status = computeLeaseExpiryStatus('2027-08-31', today)
    expect(status).not.toBeNull()
    expect(status?.phase).toBe('before_window')
    expect(status?.windowStartIso).toBe('2027-02-28')
    expect(status?.windowEndIso).toBe('2027-06-30')
    expect(status?.daysUntilExpiry).toBe(264)
  })

  it('classifies open_now inside the 6-to-2-month statutory notice window', () => {
    const today = new Date(2027, 3, 15) // 2027-04-15
    const status = computeLeaseExpiryStatus('2027-08-31', today)
    expect(status?.phase).toBe('open_now')
    expect(status?.badge).toBe('지금 통보 가능')
  })

  it('classifies implicit_renewal after the 2-month cutoff and before expiry', () => {
    const today = new Date(2027, 6, 15) // 2027-07-15
    const status = computeLeaseExpiryStatus('2027-08-31', today)
    expect(status?.phase).toBe('implicit_renewal')
    expect(status?.badge).toBe('2개월 마감 경과')
  })

  it('classifies expired when expiry date is in the past', () => {
    const today = new Date(2027, 8, 5) // 2027-09-05
    const status = computeLeaseExpiryStatus('2027-08-31', today)
    expect(status?.phase).toBe('expired')
    expect(status?.headline).toBe('만기일로부터 D+5')
  })
})

describe('TesterBanner beta vs Play Store live toggle', () => {
  it('defaults to Play Store live mode unless NEXT_PUBLIC_PLAY_STORE_LIVE is explicitly "false"', () => {
    expect(isPlayStoreLive(undefined)).toBe(true)
    expect(isPlayStoreLive('true')).toBe(true)
    expect(isPlayStoreLive('false')).toBe(false)
  })

  it('renders beta tester banner when playStoreLive is false', () => {
    render(<TesterBanner playStoreLive={false} />)
    expect(screen.getByText('안드로이드 테스터 12명을 모집합니다')).toBeTruthy()
    expect(screen.getByText('테스터 참여 방법 보기')).toBeTruthy()
  })

  it('renders Google Play official download banner when playStoreLive is true', () => {
    render(<TesterBanner playStoreLive={true} />)
    expect(screen.getByText('입주해 Android 앱이 정식 출시되었습니다')).toBeTruthy()
    const playLink = screen.getByRole('link', { name: 'Google Play에서 무료 다운로드' })
    expect(playLink.getAttribute('href')).toBe(PLAY_STORE_URL)
    expect(screen.getByRole('link', { name: '아이폰 홈 화면 추가 안내' })).toBeTruthy()
  })

  it('compact variant is one line with the same install paths and no big heading', () => {
    render(<TesterBanner playStoreLive={true} variant="compact" />)
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.getByRole('link', { name: 'Google Play 설치' }).getAttribute('href')).toBe(PLAY_STORE_URL)
    expect(screen.getByRole('link', { name: '아이폰 안내' }).getAttribute('href')).toBe('/install?from=home_banner')
  })

  it('compact variant keeps the tester path while the store is not live', () => {
    render(<TesterBanner playStoreLive={false} variant="compact" />)
    expect(screen.getByRole('link', { name: '참여 방법 보기' }).getAttribute('href')).toBe('/tester?from=home_banner')
  })

  it('defaults appStoreLive to false and switches to App Store links when enabled', () => {
    expect(isAppStoreLive(undefined)).toBe(false)
    expect(isAppStoreLive('false')).toBe(false)
    expect(isAppStoreLive('true')).toBe(true)

    render(<TesterBanner playStoreLive={true} appStoreLive={true} variant="compact" />)
    expect(screen.getByRole('link', { name: 'App Store 설치' }).getAttribute('href')).toBe(APP_STORE_URL)
  })

  it('renders App Store download button in full banner when appStoreLive is true', () => {
    render(<TesterBanner playStoreLive={true} appStoreLive={true} />)
    expect(screen.getByText('입주해 Android · iOS 앱이 정식 출시되었습니다')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'App Store에서 무료 다운로드' }).getAttribute('href')).toBe(APP_STORE_URL)
  })
})
