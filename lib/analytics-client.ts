/**
 * Client-side analytics — no DB imports.
 * Import this in client components/hooks.
 * For server-side tracking, use lib/analytics.ts → trackServer.
 *
 * Dev mode: console.log all events for easy debugging.
 * Prod mode: fire-and-forget POST to /api/analytics/event.
 * PostHog-ready: swap the prod implementation when PostHog is integrated.
 */

import { logger } from './logger'
import type { EventName } from './analytics-events'

// 이름 목록은 lib/analytics-events.ts 한 곳에만 둔다. 여기서는 다시 내보내기만 한다.
export type { EventName }

export interface TrackClientOptions {
  sessionId?: string
  properties?: Record<string, unknown>
  [key: string]: unknown
}

const isDev =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

const FIRST_VISIT_KEY = 'ipjuhae.first-visit-day'
const TAB_KEY = 'ipjuhae.tab-session'

/**
 * 흐름 측정용 맥락(lib/analytics-events.ts 의 funnelContextOf 참고).
 * 첫 방문 날짜는 이 기기에만 두고 서버에는 'new' | 'returning'만 보낸다.
 * 탭 번호는 sessionStorage 에 두어 탭을 닫으면 사라진다.
 * 저장소를 못 쓰는 환경(사생활 보호 모드 등)에서는 아무것도 붙이지 않는다.
 */
export function funnelContext(now: Date = new Date()): { visit?: 'new' | 'returning'; tab?: string } {
  const out: { visit?: 'new' | 'returning'; tab?: string } = {}
  if (typeof window === 'undefined') return out
  try {
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now)
    const first = window.localStorage.getItem(FIRST_VISIT_KEY)
    if (!first) window.localStorage.setItem(FIRST_VISIT_KEY, today)
    out.visit = first && first < today ? 'returning' : 'new'
  } catch {
    // 저장소를 못 쓰면 구분하지 않는다.
  }
  try {
    // "날짜:번호"로 저장하고, 날짜가 바뀌면 새 번호를 만든다. 탭을 밤새 열어 둬도 다음 날과 묶이지 않는다.
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now)
    const [day, stored] = (window.sessionStorage.getItem(TAB_KEY) ?? '').split(':')
    let tab = day === today && stored && /^[a-z0-9]{12}$/.test(stored) ? stored : ''
    if (!tab) {
      const bytes = new Uint8Array(12)
      window.crypto.getRandomValues(bytes)
      tab = Array.from(bytes, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')
      window.sessionStorage.setItem(TAB_KEY, `${today}:${tab}`)
    }
    out.tab = tab
  } catch {
    // 저장소를 못 쓰면 탭 번호를 붙이지 않는다.
  }
  return out
}

/**
 * Client-side track: fire-and-forget POST to /api/analytics/event.
 * In dev mode, also logs to browser console for easy verification.
 * Never throws — analytics must not block main flow.
 */
export function track(event: EventName, options: TrackClientOptions = {}): void {
  try {
    const { sessionId, properties = {} } = options

    // Dev mode: console.log for easy debugging & event verification
    if (isDev) {
      console.log(
        `%c[analytics] ${event}`,
        'color: #6366f1; font-weight: bold',
        properties,
      )
    }

    const body = JSON.stringify({
      event_name: event,
      // 호출한 쪽이 같은 이름을 보내도 맥락 값이 이긴다(형식은 서버가 다시 검사한다).
      properties: { ...properties, ...funnelContext() },
      session_id: sessionId,
    })

    // Prod: POST to analytics API (PostHog swap-ready)
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' })
      navigator.sendBeacon('/api/analytics/event', blob)
    } else {
      fetch('/api/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {
        // intentionally swallowed
      })
    }
  } catch (err) {
    logger.error('[analytics:track] failed to track event', { event, error: err })
  }
}

/** @deprecated Use track instead */
export const trackEvent = track
