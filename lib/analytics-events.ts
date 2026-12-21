/**
 * 이벤트 이름과 익명 규칙의 단일 출처.
 *
 * 전에는 이름 목록이 세 군데(클라이언트 union, 서버 union, 라우트의 VALID_EVENTS)에
 * 복사돼 있었다. 라우트 목록에서 빠진 이름은 200 OK를 받고 조용히 버려진다 —
 * 실제로 `match_view_toggle`이 그 상태였다. 목록을 여기 한 곳으로 모은다.
 *
 * DB도 React도 import 하지 않는다. 순수 상수와 함수만 둔다.
 * 그래야 클라이언트·서버·라우트가 전부 같은 목록을 본다.
 */

export const EVENT_NAMES = [
  'contract_talk_created', 'contract_talk_responded', 'contract_talk_schedule_agreed', 'contract_talk_completed', 'contract_talk_cancelled',
  'page_view',
  'user_signup',
  'profile_complete',
  'profile_submitted',
  'listing_created',
  'listing_submitted',
  'match_generated',
  'match_viewed',
  'match_view_toggle',
  'listing_viewed',
  // /check 결과 화면 → 테스터 전환 깔때기. 아래 ANONYMOUS_ONLY_EVENTS 참고.
  'check_candidate_saved',
  'check_summary_requested',
  'check_backup_restored',
  'check_link_copied',
  'check_comparison_viewed',
  'check_checklist_updated',
  'check_started',
  'check_next_action_clicked',
  'check_result_viewed',
  'tester_invite_shown',
  'tester_invite_clicked',
  'install_guide_clicked',
  // 무료 도구(/tools/*). 어느 도구인지는 아래 TOOL_KEYS 값으로만 남긴다.
  'tool_result_viewed',
  'tool_cta_clicked',
  // 사전 신청 제출(등기부 변동 알림, 중개사 파일럿). 무엇을 신청했는지는 WAITLIST_INTERESTS 값으로만 남긴다.
  'waitlist_submitted',
] as const

export type EventName = (typeof EVENT_NAMES)[number]

/** 도구 이벤트의 `tool` 속성에 저장할 수 있는 값 전부. 그 밖의 값은 서버에서 버린다. */
export const TOOL_KEYS = [
  'hug_check',
  'special_terms',
  'contract_day',
  'rent_convert',
  'broker_fee',
  'move_out',
  'renewal_5pct',
] as const

export type ToolKey = (typeof TOOL_KEYS)[number]

export function isToolKey(value: unknown): value is ToolKey {
  return typeof value === 'string' && (TOOL_KEYS as readonly string[]).includes(value)
}

export function isEventName(value: unknown): value is EventName {
  return typeof value === 'string' && (EVENT_NAMES as readonly string[]).includes(value)
}

/**
 * 익명 전용 이벤트.
 *
 * `/check`는 가입 없이 쓰는 화면이다. 로그인한 사람이 쓰더라도 그 이용 기록이
 * 계정과 묶이면 안 된다. 이 목록의 이벤트는 서버가 로그인 조회를 아예 하지 않고
 * user_id / session_id 를 NULL로 고정한다.
 *
 * 화면마다 조심하게 만들지 않는다. 서버 한 곳에서 못박는다.
 */
export const ANONYMOUS_ONLY_EVENTS = [
  'contract_talk_created', 'contract_talk_responded', 'contract_talk_schedule_agreed', 'contract_talk_completed', 'contract_talk_cancelled',
  'check_candidate_saved',
  'check_summary_requested',
  'check_backup_restored',
  'check_link_copied',
  'check_comparison_viewed',
  'check_checklist_updated',
  'check_started',
  'check_next_action_clicked',
  'check_result_viewed',
  'tester_invite_shown',
  'tester_invite_clicked',
  'install_guide_clicked',
  'tool_result_viewed',
  'tool_cta_clicked',
  'waitlist_submitted',
] as const satisfies readonly EventName[]

/** `waitlist_submitted`의 `interest` 값 전부. 그 밖의 값은 버린다. */
export const WAITLIST_INTERESTS = ['registry_alert', 'broker_pilot'] as const
export type WaitlistInterest = (typeof WAITLIST_INTERESTS)[number]

/**
 * 흐름 측정용 맥락. 사람을 날짜를 넘어 따라가지 않으면서 비율을 계산하기 위한 두 값만 둔다.
 *
 * - `visit`: 'new' | 'returning'. 이 브라우저에서 처음 온 날인지 아닌지. 날짜 자체는 보내지 않는다.
 * - `tab`: 브라우저 탭을 닫으면 사라지는 임시 번호(sessionStorage). 같은 탭 안에서
 *   점검 시작 → 결과 → 저장이 이어졌는지만 센다. 다음 날, 다른 탭과는 묶이지 않는다.
 *
 * 둘 다 형식이 정확히 맞을 때만 저장한다. 자유 문자열이 식별자로 쓰이지 않게 한다.
 */
export const VISIT_KINDS = ['new', 'returning'] as const
const TAB_ID = /^[a-z0-9]{12}$/

export function funnelContextOf(properties: unknown): { visit?: string; tab?: string } {
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return {}
  const source = properties as Record<string, unknown>
  const out: { visit?: string; tab?: string } = {}
  if ((VISIT_KINDS as readonly unknown[]).includes(source.visit)) out.visit = source.visit as string
  if (typeof source.tab === 'string' && TAB_ID.test(source.tab)) out.tab = source.tab
  return out
}

/**
 * 계정과 묶여 저장되는 이벤트에서는 흐름 맥락을 지운다.
 * 남겨 두면 같은 탭의 익명 /check 기록과 `tab` 값으로 이어 붙여 계정을 알아낼 수 있다.
 */
export function withoutFunnelContext(properties: unknown): Record<string, unknown> {
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) return {}
  const rest: Record<string, unknown> = { ...(properties as Record<string, unknown>) }
  delete rest.tab
  delete rest.visit
  return rest
}

export function isAnonymousOnlyEvent(event: string): boolean {
  return (ANONYMOUS_ONLY_EVENTS as readonly string[]).includes(event)
}

/**
 * 익명으로만 기록하는 경로.
 *
 * 깔때기 3종만 익명으로 처리하면 같은 화면의 `page_view`가 계정에 붙어 남는다 —
 * "몇 시에 누가 /check를 썼는지"가 그대로 남는 셈이라, 가입 없이 쓰는 화면이라는
 * 전제도 개인정보처리방침에 적은 문장도 지켜지지 않는다.
 *
 * 경로 자체를 여기 등록해 두고 서버가 판정한다. 하위 경로(`/check/xxx`)도 포함한다.
 *
 * `/tools/*`의 page_view는 전부 `/tools` 하나로 합쳐진다. 도구별 구분은
 * `tool_result_viewed` / `tool_cta_clicked`의 `tool` 값으로 한다.
 */
export const ANONYMOUS_PATHS = ['/check', '/contract-talk', '/tools'] as const

/**
 * 주어진 경로가 익명 경로면 그 **정규화된 경로**를 돌려준다. 아니면 null.
 *
 * 클라이언트가 보낸 문자열을 그대로 저장하지 않고 이 목록의 값으로 바꿔 넣는다.
 * 쿼리스트링이나 경로에 섞여 들어온 식별자가 저장될 여지를 없애기 위해서다.
 */
export function anonymousPathOf(value: unknown): string | null {
  if (typeof value !== 'string') return null

  // 쿼리·해시를 떼고 비교한다. `?token=...` 같은 게 붙어 와도 저장되지 않는다.
  const path = value.split(/[?#]/)[0]

  for (const base of ANONYMOUS_PATHS) {
    if (path === base || path.startsWith(`${base}/`)) return base
  }

  return null
}

/**
 * 이 요청을 익명으로 저장해야 하는지 판정한다.
 *
 * 익명이면 저장할 속성 묶음을, 아니면 null을 돌려준다.
 * 라우트가 이 함수 하나만 보면 되도록 판정과 속성 정리를 여기서 함께 끝낸다.
 */
export function resolveAnonymousProperties(
  event: EventName,
  properties: unknown
): Record<string, string> | null {
  if (isAnonymousOnlyEvent(event)) {
    const clean: Record<string, string> = sanitizeAnonymousProperties(properties)
    if (event === 'check_next_action_clicked' && properties && typeof properties === 'object') {
      const action = (properties as Record<string, unknown>).action
      if (action === 'ask' || action === 'contract_talk' || action === 'guide') clean.action = action
    }
    if (event === 'tool_result_viewed' || event === 'tool_cta_clicked') {
      // `tool`은 공용 허용 키에 넣지 않는다. 넣으면 자유 문자열로 저장된다.
      const tool =
        properties && typeof properties === 'object'
          ? (properties as Record<string, unknown>).tool
          : undefined
      if (isToolKey(tool)) clean.tool = tool
    }
    if (event === 'waitlist_submitted' && properties && typeof properties === 'object') {
      const interest = (properties as Record<string, unknown>).interest
      if ((WAITLIST_INTERESTS as readonly unknown[]).includes(interest)) clean.interest = interest as string
    }
    return { ...clean, ...funnelContextOf(properties) }
  }

  // 익명 경로의 page_view. 경로만 정규화해서 남기고 식별자는 붙이지 않는다.
  if (event === 'page_view') {
    const source =
      properties && typeof properties === 'object' && !Array.isArray(properties)
        ? (properties as Record<string, unknown>)
        : {}
    const path = anonymousPathOf(source.path)
    if (path) {
      return { path, ...sanitizeAnonymousProperties(source), ...funnelContextOf(source) }
    }
  }

  return null
}

/**
 * 익명 이벤트에 실려도 되는 속성 키 — 허용 목록.
 *
 * 여기 없는 키는 서버에서 버린다. 금액(`deposit`, `market_price`)이나
 * 식별자(`user_id`, `device_id`)를 담을 수 있는 키는 통과 자체가 안 된다.
 * 클라이언트가 실수로 보내도 저장되지 않는다.
 */
export const ANONYMOUS_PROPERTY_KEYS = [
  'surface', // 'web' | 'app'
  'level', // 위험 등급 버킷 (safe/caution/danger/critical)
  'from', // 유입 채널 태그 (?from=cafe)
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'referrer_host',
] as const

export type AnonymousPropertyKey = (typeof ANONYMOUS_PROPERTY_KEYS)[number]

const MAX_VALUE_LEN = 64

/**
 * 허용 목록에 있는 키만 남기고 값을 문자열로 정규화한다.
 * 제어문자를 지우고 64자에서 자른다. 비면 버린다.
 */
export function sanitizeAnonymousProperties(
  input: unknown
): Partial<Record<AnonymousPropertyKey, string>> {
  const out: Partial<Record<AnonymousPropertyKey, string>> = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out

  const source = input as Record<string, unknown>

  for (const key of ANONYMOUS_PROPERTY_KEYS) {
    const raw = source[key]
    if (raw === null || raw === undefined) continue
    if (typeof raw === 'object') continue

    // eslint-disable-next-line no-control-regex
    const cleaned = String(raw)
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, MAX_VALUE_LEN)
    if (cleaned.length > 0) out[key] = cleaned
  }

  return out
}
