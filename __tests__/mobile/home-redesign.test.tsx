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

const api = {
  fetchTenantProfile: vi.fn(),
  fetchLandlordStats: vi.fn(),
  fetchCommunityPosts: vi.fn(),
}
const authUser: { current: { userType: string; name?: string } } = {
  current: { userType: 'tenant', name: '김다운' },
}
const storage = new Map<string, string>()
const openedUrls: string[] = []

const harness = globalThis as typeof globalThis & {
  __homeRedesignQA?: {
    api: typeof api
    authUser: typeof authUser
    storage: Map<string, string>
    openedUrls: string[]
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
  dir = mkdtempSync(join(process.cwd(), 'node_modules/.qa-home-redesign-'))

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
export const Linking = { openURL: async url => { globalThis.__homeRedesignQA.openedUrls.push(url); } };
`
  )
  const asyncStorage = join(dir, 'async-storage.js')
  writeFileSync(
    asyncStorage,
    `const store = () => globalThis.__homeRedesignQA.storage;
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
  writeFileSync(auth, `export const useAuth = () => ({ user: globalThis.__homeRedesignQA.authUser.current });`)
  const apiShim = join(dir, 'api.js')
  writeFileSync(
    apiShim,
    `export const fetchTenantProfile = (...a) => globalThis.__homeRedesignQA.api.fetchTenantProfile(...a);
export const fetchLandlordStats = (...a) => globalThis.__homeRedesignQA.api.fetchLandlordStats(...a);
export const fetchCommunityPosts = (...a) => globalThis.__homeRedesignQA.api.fetchCommunityPosts(...a);
`
  )
  const notif = join(dir, 'notif.js')
  writeFileSync(notif, `export const disableLeaseReminders = async () => {};`)
  const toggle = join(dir, 'toggle.js')
  writeFileSync(toggle, `export default function LeaseReminderToggle() { return null; }`)

  const outfile = join(dir, 'HomeScreen.mjs')
  await build({
    entryPoints: [join(process.cwd(), 'mobile/src/screens/HomeScreen.tsx')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile,
    external: ['react'],
    plugins: [
      {
        name: 'home-redesign-qa',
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

  HomeScreen = (await import(/* @vite-ignore */ pathToFileURL(outfile).href)).default
})

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
  delete harness.__homeRedesignQA
})

beforeEach(() => {
  vi.clearAllMocks()
  storage.clear()
  openedUrls.length = 0
  authUser.current = { userType: 'tenant', name: '김다운' }
  api.fetchTenantProfile.mockResolvedValue({ trustScore: 82, isComplete: true })
  api.fetchLandlordStats.mockResolvedValue({
    propertyCount: 3,
    totalViews: 120,
    totalFavorites: 9,
    unreadMessages: 2,
  })
  api.fetchCommunityPosts.mockResolvedValue([
    { id: 'p1', audience: 'tenant', category: null, title: '전세 근저당 60% 계약해도 될까요?', viewCount: 41, commentCount: 4, createdAt: '2026-12-30T00:00:00Z', authorRole: 'tenant' },
    { id: 'p2', audience: 'broker', category: null, title: '성남 오피스텔 특약 문구 공유', viewCount: 28, commentCount: 2, createdAt: '2026-12-30T00:00:00Z', authorRole: 'broker' },
  ])
  harness.__homeRedesignQA = { api, authUser, storage, openedUrls }
})

afterEach(cleanup)

describe('HomeScreen v1.3 리디자인', () => {
  it('공인중개사 홈은 준비 중 경고 대신 상담 툴킷 히어로를 보여주고 핵심 화면으로 이동한다', async () => {
    authUser.current = { userType: 'broker', name: '박소장' }
    const navigate = vi.fn()
    render(<HomeScreen navigation={{ navigate }} />)

    await screen.findByText('공인중개사 상담 툴킷')
    expect(screen.getByText('손님 상담, 10초 만에 안심 검증')).toBeVisible()
    expect(screen.queryByText(/아직 준비 중입니다/)).toBeNull()

    fireEvent.click(screen.getByText('보증금 10초 점검'))
    expect(navigate).toHaveBeenCalledWith('DepositCheck')

    fireEvent.click(screen.getByText('신뢰센터'))
    expect(navigate).toHaveBeenCalledWith('TrustCenter')
  })

  it('임차인 홈에서 보증금·등기부 분석은 외부 브라우저 대신 네이티브 안전점검 탭으로 이동한다', async () => {
    const navigate = vi.fn()
    render(<HomeScreen navigation={{ navigate }} />)

    await screen.findByText('계약할 집, 보증금 안전한가요?')

    fireEvent.click(screen.getByText('보증금·등기부 분석'))
    expect(navigate).toHaveBeenCalledWith('DepositCheck')
    expect(openedUrls).toEqual([])

    fireEvent.click(screen.getByText('원상복구·수리비 판정'))
    expect(openedUrls[0]).toContain('https://www.ipjuhae.com/tools/move-out')
  })

  it('만기일 미등록 상태에서는 입력창 대신 슬림 배너를 보여주고 탭하면 입력창이 열린다', async () => {
    render(<HomeScreen navigation={{ navigate: vi.fn() }} />)

    await screen.findByText('내 전월세 만기일 등록')
    expect(screen.queryByPlaceholderText(/YYYY-MM-DD/)).toBeNull()

    fireEvent.click(screen.getByText('내 전월세 만기일 등록'))
    expect(screen.getByPlaceholderText(/YYYY-MM-DD/)).toBeVisible()
  })

  it('최신 커뮤니티 질문 펄스를 표시하고 글 선택 시 상세 화면으로 이동한다', async () => {
    const navigate = vi.fn()
    render(<HomeScreen navigation={{ navigate }} />)

    const firstPost = await screen.findByText('전세 근저당 60% 계약해도 될까요?')
    fireEvent.click(firstPost)

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('CommunityPost', { postId: 'p1' })
    })
  })
})
