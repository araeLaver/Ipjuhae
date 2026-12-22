// @vitest-environment jsdom
/**
 * 만기일 알림(모바일). 예약 목록 순수 함수, 예약·취소 서비스, 홈 화면 토글을 함께 본다.
 *
 * `mobile/`은 Expo 전용이라 esbuild로 묶고 네이티브 모듈만 흉내 낸다. 앱 소스는 실제 코드다.
 */
import React from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { TextEncoder } from 'node:util'

interface Reminder { id: string; dateIso: string; fireAt: Date; title: string; body: string }
interface ReminderState { enabled: boolean; permission: string; blocked: boolean; error: string | null }
interface ScheduledRequest {
  identifier: string
  content: { title: string; body: string }
  trigger: { type: string; date: Date; channelId: string } | null
}

const device = {
  storage: new Map<string, string>(),
  scheduled: new Map<string, ScheduledRequest>(),
  permission: 'undetermined',
  onRequest: 'granted',
  requestCount: 0,
  settingsOpened: 0,
  /** 이 식별자를 예약할 때 실패한다 */
  failScheduleId: null as string | null,
  failCancel: false,
  /** 취소 요청이 끝나지 않는다 */
  hangCancel: false,
  failRemove: false,
  appStateListeners: new Set<(status: string) => void>(),
  alerts: [] as { title: string; buttons?: { text: string; onPress?: () => unknown }[] }[],
  deleteAccount: vi.fn(),
  logout: vi.fn(),
}

const EXPIRY_KEY = 'ipjuhae_lease_expiry_v1'
const TOGGLE_KEY = 'lease_reminders_enabled_v1'
const OTHER_ID = 'some-other-notification'
const ALL_IDS = [
  'lease-reminder-window-start',
  'lease-reminder-deadline-14d',
  'lease-reminder-deadline-3d',
]

let buildLeaseReminders: (expiryIso: string, now?: Date) => Reminder[]
let enableLeaseReminders: (expiryIso: string) => Promise<ReminderState>
let disableLeaseReminders: () => Promise<ReminderState>
let syncLeaseReminders: (expiryIso: string | null) => Promise<ReminderState>
let disableNotifications: () => Promise<unknown>
let apiClient: { clearTokens: () => Promise<void> }
let HomeScreen: React.ComponentType<any>
let SettingsScreen: React.ComponentType<any>

const SHIMS: Record<string, string> = {
  'expo-constants': `export default { expoConfig: { extra: {} } }`,
  '@react-navigation/native': `import React from 'react'; export const useFocusEffect = fn => React.useEffect(() => fn(), [fn]);`,
  '@react-native-async-storage/async-storage': `const s = () => globalThis.__leaseQA.storage;
export default {
  getItem: async k => s().get(k) ?? null,
  setItem: async (k, v) => { s().set(k, String(v)) },
  removeItem: async k => {
    if (globalThis.__leaseQA.failRemove) throw new Error('remove failed');
    s().delete(k);
  },
  multiRemove: async ks => { ks.forEach(k => s().delete(k)) },
};`,
  'expo-notifications': `const d = () => globalThis.__leaseQA;
export const PermissionStatus = { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' };
export const AndroidImportance = { HIGH: 4 };
export const SchedulableTriggerInputTypes = { DATE: 'date' };
export function setNotificationHandler() {}
export async function setNotificationChannelAsync() {}
export async function unregisterForNotificationsAsync() {}
export async function getPermissionsAsync() { return { status: d().permission } }
export async function requestPermissionsAsync() {
  d().requestCount += 1;
  d().permission = d().onRequest;
  return { status: d().permission };
}
export async function scheduleNotificationAsync(request) {
  if (d().failScheduleId === request.identifier) throw new Error('schedule failed');
  d().scheduled.set(request.identifier, request);
  return request.identifier;
}
export async function cancelScheduledNotificationAsync(id) {
  if (d().failCancel) throw new Error('cancel failed');
  if (d().hangCancel) await new Promise(resolve => { d().releaseCancel = resolve });
  d().scheduled.delete(id);
}`,
  'react-native': `import React from 'react';
const box = tag => ({ children, onPress }) => React.createElement(tag, { onClick: onPress }, children);
export const View = box('div'), Text = box('span'), ScrollView = box('div'), TouchableOpacity = box('button');
export const RefreshControl = () => null;
export const ActivityIndicator = () => React.createElement('progress');
export const TextInput = ({ value, onChangeText, placeholder }) =>
  React.createElement('input', { value, placeholder, onChange: e => onChangeText(e.target.value) });
export const Switch = ({ value, onValueChange, disabled, accessibilityLabel }) =>
  React.createElement('button', { role: 'switch', 'aria-checked': value, 'aria-label': accessibilityLabel, disabled, onClick: () => onValueChange(!value) });
export const StyleSheet = { create: s => s };
export const Alert = { alert: (title, _message, buttons) => { globalThis.__leaseQA.alerts.push({ title, buttons }) } };
export const Platform = { OS: 'ios' };
export const Linking = { openURL: async () => {}, openSettings: async () => { globalThis.__leaseQA.settingsOpened += 1 } };
export const AppState = { currentState: 'active', addEventListener: (_event, fn) => {
  globalThis.__leaseQA.appStateListeners.add(fn);
  return { remove: () => globalThis.__leaseQA.appStateListeners.delete(fn) };
} };`,
  '../contexts/AuthContext': `const user = { userType: 'admin', name: 'QA' }; export const useAuth = () => ({ user, logout: () => globalThis.__leaseQA.logout() });`,
  '../services/api': `export const deleteAccount = () => globalThis.__leaseQA.deleteAccount();`,
  'react-native-safe-area-context': `import React from 'react'; export const SafeAreaView = ({ children }) => React.createElement('div', {}, children);`,
}

beforeAll(async () => {
  class Encoder extends TextEncoder {
    encode(input = '') {
      return new Uint8Array(super.encode(input))
    }
  }
  globalThis.TextEncoder = Encoder as typeof globalThis.TextEncoder
  const { build } = await import('esbuild')
  const built = await build({
    stdin: {
      contents: `export * from './mobile/src/lib/lease-reminders';
export * from './mobile/src/services/notificationService';
export { apiClient } from './mobile/src/services/apiClient';
export { default as HomeScreen } from './mobile/src/screens/HomeScreen';
export { default as SettingsScreen } from './mobile/src/screens/SettingsScreen';`,
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    bundle: true,
    format: 'cjs',
    write: false,
    external: ['react'],
    tsconfigRaw: '{}',
    logLevel: 'error',
    plugins: [
      {
        name: 'lease-reminder-shims',
        setup(b) {
          b.onResolve({ filter: /.*/ }, ({ path }) =>
            path in SHIMS ? { path, namespace: 'shim' } : undefined
          )
          b.onLoad({ filter: /.*/, namespace: 'shim' }, ({ path }) => ({
            contents: SHIMS[path],
            loader: 'js',
          }))
        },
      },
    ],
  })
  const mod: { exports: any } = { exports: {} }
  new Function('module', 'exports', 'require', built.outputFiles[0].text)(
    mod,
    mod.exports,
    () => React
  )
  ;({
    buildLeaseReminders,
    enableLeaseReminders,
    disableLeaseReminders,
    syncLeaseReminders,
    disableNotifications,
    apiClient,
    HomeScreen,
    SettingsScreen,
  } = mod.exports)
}, 30_000)

const fetchSpy = vi.fn()

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-20T03:00:00Z'))
  device.storage.clear()
  device.scheduled.clear()
  device.scheduled.set(OTHER_ID, {
    identifier: OTHER_ID,
    content: { title: '다른 알림', body: '' },
    trigger: null,
  })
  device.appStateListeners.clear()
  Object.assign(device, {
    permission: 'undetermined',
    onRequest: 'granted',
    requestCount: 0,
    settingsOpened: 0,
    failScheduleId: null,
    failCancel: false,
    hangCancel: false,
    failRemove: false,
    alerts: [],
  })
  device.deleteAccount.mockReset().mockResolvedValue(undefined)
  device.logout.mockReset().mockResolvedValue(undefined)
  ;(globalThis as any).__leaseQA = device
  fetchSpy.mockReset()
  vi.stubGlobal('fetch', fetchSpy)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const before = new Date('2026-12-20T03:00:00Z')
const datesOf = (reminders: Reminder[]) => reminders.map((r) => r.dateIso)
const leaseIds = () => [...device.scheduled.keys()].filter((id) => id !== OTHER_ID)
const fireTimes = () =>
  leaseIds().map((id) => device.scheduled.get(id)!.trigger!.date.toISOString())

describe('buildLeaseReminders', () => {
  it('통보 시작일, 마감 14일 전, 3일 전을 이른 순서로 만든다', () => {
    const reminders = buildLeaseReminders('2027-08-15', before)
    expect(reminders.map((r) => r.id)).toEqual(ALL_IDS)
    expect(datesOf(reminders)).toEqual(['2027-02-15', '2027-06-01', '2027-06-12'])
  })

  it('한국 시간 오전 10시에 울린다', () => {
    expect(buildLeaseReminders('2027-08-15', before).map((r) => r.fireAt.toISOString())).toEqual([
      '2027-02-15T01:00:00.000Z',
      '2027-06-01T01:00:00.000Z',
      '2027-06-12T01:00:00.000Z',
    ])
  })

  it.each([
    ['Asia/Seoul', -540],
    ['America/Los_Angeles', 480],
    ['Pacific/Kiritimati', -840],
  ])(
    '기기 시간대가 %s여도 같은 시각이다',
    (timeZone, offsetMinutes) => {
      vi.stubEnv('TZ', timeZone)
      try {
        // 시간대가 실제로 바뀌지 않으면 이 케이스는 아무것도 확인하지 못한다.
        expect(new Date().getTimezoneOffset()).toBe(offsetMinutes)
        expect(buildLeaseReminders('2027-08-15', before)[0].fireAt.toISOString()).toBe(
          '2027-02-15T01:00:00.000Z'
        )
      } finally {
        vi.unstubAllEnvs()
      }
    }
  )

  it('월말 만기는 짧은 달의 마지막 날로 맞춘다', () => {
    expect(datesOf(buildLeaseReminders('2027-08-31', before))).toEqual([
      '2027-02-28',
      '2027-06-16',
      '2027-06-27',
    ])
  })

  it('윤년이면 2월 29일을 쓴다', () => {
    expect(datesOf(buildLeaseReminders('2028-08-31', before))[0]).toBe('2028-02-29')
    // 마감일이 2028-02-29라 14일 전과 3일 전도 그 날 기준이다.
    expect(datesOf(buildLeaseReminders('2028-04-30', before)).slice(1)).toEqual([
      '2028-02-15',
      '2028-02-26',
    ])
    // 윤년 2월을 건너 빼는 경우: 마감 2028-03-01
    expect(datesOf(buildLeaseReminders('2028-05-01', before)).slice(1)).toEqual([
      '2028-02-16',
      '2028-02-27',
    ])
  })

  it('지난 날짜는 뺀다', () => {
    expect(datesOf(buildLeaseReminders('2027-08-15', new Date('2027-06-05T00:00:00Z')))).toEqual([
      '2027-06-12',
    ])
    expect(buildLeaseReminders('2027-08-15', new Date('2027-07-01T00:00:00Z'))).toEqual([])
    expect(buildLeaseReminders('2026-01-01', before)).toEqual([])
  })

  it('당일 오전 10시 전에는 넣고, 10시부터는 뺀다', () => {
    const at = (iso: string) => buildLeaseReminders('2027-08-15', new Date(iso)).length
    expect(at('2027-06-12T00:59:59Z')).toBe(1)
    expect(at('2027-06-12T01:00:00Z')).toBe(0)
  })

  it('잘못된 만기일이면 빈 목록이다', () => {
    expect(buildLeaseReminders('2027-02-30', before)).toEqual([])
    expect(buildLeaseReminders('', before)).toEqual([])
  })

  it('문구에 금액, 주소, 만기 날짜가 없다', () => {
    for (const { title, body } of buildLeaseReminders('2027-08-15', before)) {
      const text = `${title} ${body}`
      // 숫자는 남은 일수(14일, 3일)만 허용한다.
      expect(text.replace(/(14|3)일 남았어요/, '')).not.toMatch(/\d/)
      expect(text).not.toMatch(/만원|원\b|보증금|월세|주소|[시군구동]\s?\d/)
    }
  })
})

describe('예약과 취소', () => {
  it('켜면 권한을 요청하고 예약한다. 서버는 부르지 않는다', async () => {
    const state = await enableLeaseReminders('2027-08-15')

    expect(state).toEqual({ enabled: true, permission: 'granted', blocked: false, error: null })
    expect(device.requestCount).toBe(1)
    expect(leaseIds()).toEqual(ALL_IDS)
    expect(device.scheduled.get(ALL_IDS[0])!.trigger).toEqual({
      type: 'date',
      date: new Date('2027-02-15T01:00:00Z'),
      channelId: 'default',
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('권한을 거부하면 꺼진 채로 두고 예약하지 않는다', async () => {
    device.onRequest = 'denied'
    const state = await enableLeaseReminders('2027-08-15')

    expect(state).toMatchObject({ enabled: false, blocked: true })
    expect(device.storage.get(TOGGLE_KEY)).toBe('false')
    expect(leaseIds()).toEqual([])
  })

  it('만기일을 바꾸면 이전 예약이 남지 않고 중복되지 않는다', async () => {
    await enableLeaseReminders('2027-08-15')
    await syncLeaseReminders('2028-08-31')
    expect(fireTimes()).toEqual([
      '2028-02-29T01:00:00.000Z',
      '2028-06-16T01:00:00.000Z',
      '2028-06-27T01:00:00.000Z',
    ])

    // 앞 두 날짜가 지난 만기일로 바꾸면 이전 만기일의 예약도 사라져야 한다.
    await syncLeaseReminders('2027-02-28')
    expect(fireTimes()).toEqual(['2026-12-25T01:00:00.000Z'])
    expect(device.scheduled.has(OTHER_ID)).toBe(true)
  })

  it('끄면 이 기능의 예약만 취소한다', async () => {
    await enableLeaseReminders('2027-08-15')
    const state = await disableLeaseReminders()

    expect(state.enabled).toBe(false)
    expect([...device.scheduled.keys()]).toEqual([OTHER_ID])
    expect(device.storage.get(TOGGLE_KEY)).toBe('false')
  })

  it('켜기와 끄기가 겹쳐도 마지막 선택대로 끝난다', async () => {
    await Promise.all([
      enableLeaseReminders('2027-08-15'),
      syncLeaseReminders('2027-08-15'),
      disableLeaseReminders(),
    ])
    expect(leaseIds()).toEqual([])
  })

  it('예약이 중간에 실패하면 일부만 남기지 않고 꺼진 상태로 알린다', async () => {
    device.failScheduleId = ALL_IDS[1]
    const state = await enableLeaseReminders('2027-08-15')

    expect(state.enabled).toBe(false)
    expect(state.error).toMatch(/예약하지 못했습니다/)
    expect([...device.scheduled.keys()]).toEqual([OTHER_ID])
  })

  it('취소가 실패하면 켜진 상태로 알리고, 다음 동기화에서 정리한다', async () => {
    await enableLeaseReminders('2027-08-15')
    device.failCancel = true
    expect(await disableLeaseReminders()).toMatchObject({ enabled: true, error: expect.any(String) })

    device.failCancel = false
    expect((await syncLeaseReminders('2027-08-15')).enabled).toBe(false)
    expect(leaseIds()).toEqual([])
  })
})

describe('앱 재시작과 로그아웃', () => {
  it('재시작하면 켜 둔 토글에 맞춰 예약을 복구한다', async () => {
    device.storage.set(TOGGLE_KEY, 'true')
    device.permission = 'granted'
    expect((await syncLeaseReminders('2027-08-15')).enabled).toBe(true)
    expect(leaseIds()).toEqual(ALL_IDS)
  })

  it('켠 적이 없으면 권한도 묻지 않고 예약하지 않는다', async () => {
    expect((await syncLeaseReminders('2027-08-15')).enabled).toBe(false)
    expect(device.requestCount).toBe(0)
    expect(leaseIds()).toEqual([])
  })

  it('기기 설정에서 권한이 꺼졌으면 토글을 끄고 예약을 지운다', async () => {
    await enableLeaseReminders('2027-08-15')
    device.permission = 'denied'

    expect(await syncLeaseReminders('2027-08-15')).toMatchObject({ enabled: false, blocked: true })
    expect(device.requestCount).toBe(1)
    expect([...device.scheduled.keys()]).toEqual([OTHER_ID])
  })

  it('로그아웃해도 기기의 만기일 알림과 토글은 남는다', async () => {
    await enableLeaseReminders('2027-08-15')
    // AuthContext.logout()이 기기에서 하는 두 가지 정리
    await disableNotifications()
    await apiClient.clearTokens()

    expect(leaseIds()).toEqual(ALL_IDS)
    expect(device.storage.get(TOGGLE_KEY)).toBe('true')
  })
})

describe('계정 삭제', () => {
  beforeEach(async () => {
    device.storage.set(EXPIRY_KEY, '2027-08-15')
    await enableLeaseReminders('2027-08-15')
  })

  /** 설정 화면에서 "계정 삭제"를 누르고 확인 창의 "삭제"까지 누른다. */
  const deleteAccount = async () => {
    render(<SettingsScreen navigation={{ navigate: vi.fn() }} />)
    fireEvent.click(screen.getByText('계정 삭제'))
    const confirm = device.alerts[0].buttons!.find((button) => button.text === '삭제')!
    await act(async () => {
      await confirm.onPress!()
    })
  }
  const alertTitles = () => device.alerts.map((alert) => alert.title)

  it('성공하면 예약, 토글 값, 만기일을 지우고 다른 알림은 남긴다', async () => {
    await deleteAccount()

    await waitFor(() => expect([...device.scheduled.keys()]).toEqual([OTHER_ID]))
    expect(device.storage.has(TOGGLE_KEY)).toBe(false)
    expect(device.storage.has(EXPIRY_KEY)).toBe(false)
    expect(device.logout).toHaveBeenCalledTimes(1)
  })

  it('실패하면 아무것도 지우지 않는다', async () => {
    device.deleteAccount.mockRejectedValue(new Error('503'))
    await deleteAccount()

    expect(alertTitles()).toEqual(['계정 삭제', '삭제하지 못했습니다'])
    expect(device.logout).not.toHaveBeenCalled()
    // 대기열에 남은 정리 작업이 있다면 이 동기화보다 먼저 끝난다.
    expect((await syncLeaseReminders('2027-08-15')).enabled).toBe(true)
    expect(leaseIds()).toEqual(ALL_IDS)
    expect(device.storage.get(TOGGLE_KEY)).toBe('true')
    expect(device.storage.get(EXPIRY_KEY)).toBe('2027-08-15')
  })

  it('예약 취소가 실패해도 저장값은 지우고 로그아웃한다', async () => {
    device.failCancel = true
    await deleteAccount()

    await waitFor(() => expect(device.storage.has(EXPIRY_KEY)).toBe(false))
    expect(device.storage.has(TOGGLE_KEY)).toBe(false)
    expect(device.logout).toHaveBeenCalledTimes(1)
    expect(alertTitles()).toEqual(['계정 삭제'])
  })

  it('저장값 삭제가 실패해도 예약은 취소하고 로그아웃한다', async () => {
    device.failRemove = true
    await deleteAccount()

    await waitFor(() => expect(leaseIds()).toEqual([]))
    expect(device.logout).toHaveBeenCalledTimes(1)
    expect(alertTitles()).toEqual(['계정 삭제'])
  })

  it('정리가 끝나지 않아도 로그아웃을 기다리게 하지 않는다', async () => {
    const releases: (() => void)[] = []
    Object.defineProperty(device, 'releaseCancel', {
      configurable: true,
      set: (release: () => void) => releases.push(release),
    })
    device.hangCancel = true
    await deleteAccount()

    expect(device.logout).toHaveBeenCalledTimes(1)
    expect(leaseIds()).toEqual(ALL_IDS)

    // 다음 테스트가 같은 대기열을 쓰므로 멈춘 취소를 풀어 준다.
    await waitFor(() => expect(releases).toHaveLength(3))
    device.hangCancel = false
    releases.forEach((release) => release())
    await waitFor(() => expect(leaseIds()).toEqual([]))
  })
})

describe('홈 화면 토글', () => {
  const openHome = async () => {
    render(<HomeScreen navigation={{ navigate: vi.fn() }} />)
    const toggle = await screen.findByRole('switch', { name: '만기일 알림 받기' })
    await waitFor(() => expect(toggle).toBeEnabled())
    return toggle
  }

  beforeEach(() => {
    device.storage.set(EXPIRY_KEY, '2027-08-15')
  })

  it('화면을 여는 것만으로는 권한을 묻지 않고, 켜면 묻고 예약한다', async () => {
    const toggle = await openHome()
    expect(device.requestCount).toBe(0)

    fireEvent.click(toggle)
    await screen.findByText('다음 알림: 2월 15일 오전 10시쯤')
    await waitFor(() => expect(toggle).toBeEnabled())
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(device.requestCount).toBe(1)
    expect(leaseIds()).toEqual(ALL_IDS)
  })

  it('거부하면 토글이 꺼지고 기기 설정으로 안내한다. 허용하고 돌아오면 안내가 사라진다', async () => {
    device.onRequest = 'denied'
    const toggle = await openHome()
    fireEvent.click(toggle)

    const settings = await screen.findByText('기기 설정 열기')
    await waitFor(() => expect(toggle).toBeEnabled())
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(settings)
    expect(device.settingsOpened).toBe(1)

    const resume = () => act(async () => device.appStateListeners.forEach((fn) => fn('active')))
    // 권한 팝업이 닫히며 오는 복귀 이벤트로 안내가 사라지면 안 된다.
    await resume()
    expect(screen.getByText('기기 설정 열기')).toBeTruthy()

    device.permission = 'granted'
    await resume()
    await waitFor(() => expect(screen.queryByText('기기 설정 열기')).toBeNull())
  })

  it('화면에서 만기일을 바꾸면 새 날짜로 다시 예약한다', async () => {
    fireEvent.click(await openHome())
    await waitFor(() => expect(leaseIds()).toHaveLength(3))

    fireEvent.click(screen.getByText('변경'))
    fireEvent.change(screen.getByPlaceholderText(/YYYY-MM-DD/), {
      target: { value: '2028-08-31' },
    })
    fireEvent.click(screen.getByText('저장'))

    await waitFor(() => expect(fireTimes()[0]).toBe('2028-02-29T01:00:00.000Z'))
    await waitFor(() => expect(leaseIds()).toHaveLength(3))
  })

  it('만기일을 삭제하면 예약을 취소하고 토글 값도 끈다', async () => {
    fireEvent.click(await openHome())
    await waitFor(() => expect(device.storage.get(TOGGLE_KEY)).toBe('true'))

    fireEvent.click(screen.getByText('삭제'))
    await waitFor(() => expect(device.storage.has(EXPIRY_KEY)).toBe(false))
    expect([...device.scheduled.keys()]).toEqual([OTHER_ID])
    expect(device.storage.get(TOGGLE_KEY)).toBe('false')
  })

  it('보낼 알림이 남지 않은 만기일이면 토글 대신 안내를 보여준다', async () => {
    device.storage.set(EXPIRY_KEY, '2027-01-10')
    render(<HomeScreen navigation={{ navigate: vi.fn() }} />)
    await screen.findByText('이 만기일로 보낼 통보 알림은 더 없습니다.')
    expect(screen.queryByRole('switch')).toBeNull()
  })
})
