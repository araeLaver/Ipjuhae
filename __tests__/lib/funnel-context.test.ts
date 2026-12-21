// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { funnelContext } from '@/lib/analytics-client'
import { funnelContextOf, resolveAnonymousProperties, withoutFunnelContext } from '@/lib/analytics-events'

describe('서버: 흐름 맥락은 형식이 맞을 때만 저장한다', () => {
  it('visit 과 12자 소문자·숫자 tab 만 남긴다', () => {
    expect(funnelContextOf({ visit: 'returning', tab: 'abc123def456' })).toEqual({ visit: 'returning', tab: 'abc123def456' })
    expect(funnelContextOf({ visit: 'sometimes', tab: 'user@example.com' })).toEqual({})
    expect(funnelContextOf({ tab: 'ABC123DEF456' })).toEqual({})
    expect(funnelContextOf({ tab: 'abc123def4567' })).toEqual({})
  })

  it('익명 이벤트와 익명 경로 page_view 에 붙고, 금액·식별자는 여전히 버린다', () => {
    const props = { visit: 'new', tab: 'abc123def456', deposit: 30000, user_id: 'u1', level: 'safe' }
    expect(resolveAnonymousProperties('check_result_viewed', props)).toEqual({ level: 'safe', visit: 'new', tab: 'abc123def456' })
    expect(resolveAnonymousProperties('page_view', { ...props, path: '/check?token=x' })).toEqual({
      path: '/check', level: 'safe', visit: 'new', tab: 'abc123def456',
    })
  })

  it('계정과 묶이는 이벤트에서는 tab·visit 을 지운다', () => {
    expect(withoutFunnelContext({ tab: 'abc123def456', visit: 'new', path: '/profile' })).toEqual({ path: '/profile' })
    expect(resolveAnonymousProperties('page_view', { path: '/profile', tab: 'abc123def456' })).toBeNull()
  })

  it('사전 신청 제출은 정해진 interest 값만 남긴다', () => {
    expect(resolveAnonymousProperties('waitlist_submitted', { interest: 'broker_pilot', email: 'a@b.c' })).toEqual({ interest: 'broker_pilot' })
    expect(resolveAnonymousProperties('waitlist_submitted', { interest: 'free text' })).toEqual({})
  })
})

describe('클라이언트: 첫 방문 날짜는 기기에만 두고 구분값만 보낸다', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('처음 온 날은 new, 다음 날부터 returning', () => {
    const day1 = new Date('2026-12-21T03:00:00Z')
    const day2 = new Date('2026-12-22T03:00:00Z')
    expect(funnelContext(day1).visit).toBe('new')
    expect(funnelContext(day1).visit).toBe('new')
    expect(funnelContext(day2).visit).toBe('returning')
    expect(localStorage.getItem('ipjuhae.first-visit-day')).toBe('2026-12-21')
  })

  it('같은 탭에서는 같은 번호, 탭이 바뀌면(sessionStorage 비움) 새 번호', () => {
    const a = funnelContext().tab
    expect(a).toMatch(/^[a-z0-9]{12}$/)
    expect(funnelContext().tab).toBe(a)
    sessionStorage.clear()
    expect(funnelContext().tab).not.toBe(a)
  })

  it('탭을 밤새 열어 둬도 날짜가 바뀌면 새 번호', () => {
    const a = funnelContext(new Date('2026-12-21T14:00:00Z')).tab
    expect(funnelContext(new Date('2026-12-21T14:30:00Z')).tab).toBe(a)
    expect(funnelContext(new Date('2026-12-21T15:30:00Z')).tab).not.toBe(a) // 서울 기준 다음 날 00:30
  })
})
