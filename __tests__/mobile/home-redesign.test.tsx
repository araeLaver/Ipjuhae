// @vitest-environment jsdom
import React from 'react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { TextEncoder } from 'node:util'

let dir: string
let HomeScreen: React.ComponentType<{ navigation: { navigate: (...args: unknown[]) => void } }>
let calculateBrokerFee: (d: number, r: number) => { maxFeeManwon: number; appliedRuleLabel: string }
let calculateRenewal5Pct: (d: number, r: number) => { maxDepositManwon: number; maxRentManwon: number }

const api = {
  fetchTenantProfile: vi.fn(),
  fetchLandlordStats: vi.fn(),
  fetchDataScore: vi.fn(),
}
const authUser: { current: { userType: string; name?: string } | null } = {
  current: { userType: 'tenant', name: '김다운' },
}
const storage = new Map<string, string>()
const sharedMessages: string[] = []

const harness = globalThis as typeof globalThis & {
  __homeV2QA?: {
    api: typeof api
    authUser: typeof authUser
    storage: Map<string, string>
    sharedMessages: string[]
  }
}

beforeAll(async () => {
  class Encoder extends TextEncoder {
    encode(input = '') {
      return new Uint8Array(super.encode(input))
    }
  }
  globalThis.TextEncoder = Encoder as typeof globalThis.TextEncoder

  const { build } = await import('esbuild')
  dir = mkdtempSync(join(process.cwd(), 'node_modules/.qa-home-v2-'))

  const native = join(dir, 'native.js')
  writeFileSync(
    native,
    `import React from 'react';
const flatten = s => Array.isArray(s) ? Object.assign({}, ...s.filter(Boolean).map(flatten)) : s;
const element = tag => ({ children, style, onPress, accessibilityLabel, accessibilityRole }) =>
  React.createElement(tag, { style: flatten(style), onClick: onPress, 'aria-label': accessibilityLabel, role: accessibilityRole }, children);
export const View = element('div');
export const Text = element('span');
export const ScrollView = element('div');
export const TouchableOpacity = element('button');
export const ActivityIndicator = () => React.createElement('div', { role: 'progressbar' });
export const RefreshControl = () => null;
export const TextInput = ({ value, onChangeText, placeholder }) =>
  React.createElement('input', { value: value || '', placeholder, onChange: e => onChangeText && onChangeText(e.target.value) });
export const StyleSheet = { create: s => s };
export const Linking = { openURL: async () => {} };
export const Share = { share: async ({ message }) => { globalThis.__homeV2QA.sharedMessages.push(message); } };
`
  )
  const asyncStorage = join(dir, 'async-storage.js')
  writeFileSync(
    asyncStorage,
    `const store = () => globalThis.__homeV2QA.storage;
export default {
  getItem: async k => (store().has(k) ? store().get(k) : null),
  setItem: async (k, v) => { store().set(k, v); },
  removeItem: async k => { store().delete(k); },
};
`
  )
  const nav = join(dir, 'nav.js')
  writeFileSync(nav, `import { useEffect } from 'react'; export const useFocusEffect = fn => useEffect(() => fn(), [fn]);`)
  const auth = join(dir, 'auth.js')
  writeFileSync(auth, `export const useAuth = () => ({ user: globalThis.__homeV2QA.authUser.current });`)
  const apiShim = join(dir, 'api.js')
  writeFileSync(
    apiShim,
    `export const fetchTenantProfile = (...a) => globalThis.__homeV2QA.api.fetchTenantProfile(...a);
export const fetchLandlordStats = (...a) => globalThis.__homeV2QA.api.fetchLandlordStats(...a);
export const fetchDataScore = (...a) => globalThis.__homeV2QA.api.fetchDataScore(...a);
`
  )
  const notif = join(dir, 'notif.js')
  writeFileSync(notif, `export const disableLeaseReminders = async () => {};`)
  const toggle = join(dir, 'toggle.js')
  writeFileSync(toggle, `export default function LeaseReminderToggle() { return null; }`)

  const entry = join(dir, 'entry.ts')
  writeFileSync(
    entry,
    `export { default as HomeScreen } from '${join(process.cwd(), 'mobile/src/screens/HomeScreen.tsx')}';
export { calculateBrokerFee, calculateRenewal5Pct } from '${join(process.cwd(), 'mobile/src/lib/quickCalculators.ts')}';
`
  )

  const outfile = join(dir, 'HomeV2.mjs')
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    external: ['react'],
    plugins: [
      {
        name: 'home-v2-qa',
        setup(b) {
          b.onResolve({ filter: /^react-native$/ }, () => ({ path: native }))
          b.onResolve({ filter: /async-storage$/ }, () => ({ path: asyncStorage }))
          b.onResolve({ filter: /^@react-navigation\// }, () => ({ path: nav }))
          b.onResolve({ filter: /contexts\/AuthContext$/ }, () => ({ path: auth }))
          b.onResolve({ filter: /services\/api$/ }, () => ({ path: apiShim }))
          b.onResolve({ filter: /services\/notificationService$/ }, () => ({ path: notif }))
          b.onResolve({ filter: /components\/LeaseReminderToggle$/ }, () => ({ path: toggle }))
        },
      },
    ],
  })

  const mod = await import(/* @vite-ignore */ pathToFileURL(outfile).href)
  HomeScreen = mod.HomeScreen
  calculateBrokerFee = mod.calculateBrokerFee
  calculateRenewal5Pct = mod.calculateRenewal5Pct
})

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
  delete harness.__homeV2QA
})

beforeEach(() => {
  vi.clearAllMocks()
  storage.clear()
  sharedMessages.length = 0
  authUser.current = { userType: 'tenant', name: '김다운' }
  api.fetchTenantProfile.mockResolvedValue({ trustScore: 82, isComplete: true })
  api.fetchLandlordStats.mockResolvedValue({
    propertyCount: 3,
    totalViews: 120,
    totalFavorites: 9,
    unreadMessages: 2,
  })
  api.fetchDataScore.mockResolvedValue({
    score: 78,
    modelVersion: 'data-score-pilot-1.0',
    dimensions: { clarity: 80, completeness: 75, recency: 80, consistency: 78, verifiability: 77 },
    factCount: 5,
  })
  harness.__homeV2QA = { api, authUser, storage, sharedMessages }
})

afterEach(cleanup)

describe('HomeScreen v1.5 초슬림 핵심 가치 메인', () => {
  it('법정 복비 5천만 원 미만 ×70 경감 및 재계약 5% 상한을 정확히 계산한다', () => {
    const fee = calculateBrokerFee(1000, 30) // 1000 + 3000 = 4000 < 5000 -> 1000 + 2100 = 3100 * 0.5% = 15.5
    expect(fee.appliedRuleLabel).toContain('×70')
    expect(fee.maxFeeManwon).toBe(15.5)

    const renewal = calculateRenewal5Pct(20000, 60)
    expect(renewal.maxDepositManwon).toBe(21000)
    expect(renewal.maxRentManwon).toBe(63)
  })

  it('비로그인 첫 화면은 핵심 이유 3가지와 가입 CTA에 집중하고 과도한 위젯을 숨긴다', async () => {
    authUser.current = null
    const navigate = vi.fn()
    render(<HomeScreen navigation={{ navigate }} />)

    await screen.findByText('입주해가 해결하는 3가지')
    expect(api.fetchTenantProfile).not.toHaveBeenCalled()
    // 첫 화면에는 4-in-1 계산기 입력창이나 예시 후보 집을 펼쳐두지 않는다
    expect(screen.queryByText('HUG 126% 가입 가능 한도')).toBeNull()
    expect(screen.queryByText('저장한 후보 집 (1)')).toBeNull()

    fireEvent.click(screen.getByText('무료로 시작하기'))
    expect(navigate).toHaveBeenCalledWith('Auth', { screen: 'Register' })

    fireEvent.click(screen.getByText('로그인 없이 10초 보증금 점검해보기 ›'))
    expect(navigate).toHaveBeenCalledWith('DepositCheck')
  })

  it('로그인 후 홈은 신뢰 현황과 온디맨드 4-in-1 계산기 시트·후보 집 저장을 제공한다', async () => {
    render(<HomeScreen navigation={{ navigate: vi.fn() }} />)
    await screen.findByText('필요할 때 여는 계약 도구')
    expect(screen.getByText('신뢰 점수')).toBeVisible()

    // 4-in-1 계산기 타일을 눌렀을 때만 시트가 열린다
    fireEvent.click(screen.getByText('4-in-1 계산기'))
    expect(screen.getByText('현장 4-in-1 계산기')).toBeVisible()

    fireEvent.click(screen.getByText('+ 후보 집 저장'))
    await screen.findByText('점검한 집 #1')
    expect(storage.has('deposit_check_candidates_v1')).toBe(true)

    fireEvent.click(screen.getByText('HUG 126%'))
    expect(screen.getByText('HUG 126% 가입 가능 한도')).toBeVisible()

    fireEvent.click(screen.getByText('재계약 5%'))
    expect(screen.getByText('계약갱신요구권 5% 법정 상한')).toBeVisible()

    fireEvent.click(screen.getByText('법정 복비'))
    expect(screen.getByText('법정 중개보수 상한 (VAT 별도)')).toBeVisible()
  })

  it('공인중개사 홈은 빠른 시작과 필수 특약 3줄 공유 시트를 앱 내부에서 바로 연다', async () => {
    authUser.current = { userType: 'broker', name: '박소장' }
    render(<HomeScreen navigation={{ navigate: vi.fn() }} />)

    await screen.findByText('손님 상담 자리에서 바로 꺼내 쓰세요')
    expect(screen.queryByText(/아직 준비 중입니다/)).toBeNull()

    fireEvent.click(screen.getAllByText('필수 특약 3줄')[0])
    expect(screen.getByText('전월세 필수 특약 3줄')).toBeVisible()

    fireEvent.click(screen.getByText('전체 특약 한 번에 공유'))
    await waitFor(() => expect(sharedMessages.length).toBe(1))
    expect(sharedMessages[0]).toContain('근저당권')
  })

  it('임대인 홈에도 임대인 신뢰 점수(DATA SCORE)와 신뢰센터 이동을 표시한다', async () => {
    authUser.current = { userType: 'landlord', name: '이집주' }
    const navigate = vi.fn()
    render(<HomeScreen navigation={{ navigate }} />)

    await screen.findByText('임대인 신뢰 점수')
    expect(screen.getByText('78점')).toBeVisible()

    fireEvent.click(screen.getByText('신뢰센터 ›'))
    expect(navigate).toHaveBeenCalledWith('TrustCenter')
  })
})
