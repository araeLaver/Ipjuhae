import { describe, expect, it } from 'vitest'
import {
  buildBalanceDayIcs,
  escapeIcsText,
  foldIcsLine,
  isValidIsoDate,
} from '@/lib/calendar-ics'

const NOW = new Date('2026-12-21T05:06:07Z')
const build = (date: string) => buildBalanceDayIcs({ date, now: NOW, uid: 'qa-uid@ipjuhae.com' })
/** 접힌 줄을 펴서 속성 줄 목록으로 돌려준다 */
const unfold = (ics: string) => ics.replace(/\r\n /g, '').split('\r\n')

describe('buildBalanceDayIcs', () => {
  it('모든 줄을 CRLF로 끝내고 맨 끝에도 CRLF가 있다', () => {
    const ics = build('2027-01-15')
    expect(ics.endsWith('\r\n')).toBe(true)
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  })

  it('잔금일 종일 일정: 시작은 그날, 끝은 다음 날(VALUE=DATE)', () => {
    const lines = unfold(build('2027-01-15'))
    expect(lines).toContain('DTSTART;VALUE=DATE:20270115')
    expect(lines).toContain('DTEND;VALUE=DATE:20270116')
  })

  it('월말·연말·윤년에도 다음 날을 맞게 계산한다', () => {
    expect(unfold(build('2026-12-31'))).toContain('DTEND;VALUE=DATE:20270101')
    expect(unfold(build('2028-02-28'))).toContain('DTEND;VALUE=DATE:20280229')
    expect(unfold(build('2027-02-28'))).toContain('DTEND;VALUE=DATE:20270301')
  })

  it('하루 전(전날 오전 9시) 알림이 들어 있다', () => {
    const ics = unfold(build('2027-01-15'))
    const start = ics.indexOf('BEGIN:VALARM')
    const end = ics.indexOf('END:VALARM')
    expect(start).toBeGreaterThan(-1)
    const alarm = ics.slice(start, end)
    expect(alarm).toContain('ACTION:DISPLAY')
    expect(alarm).toContain('TRIGGER:-PT15H')
    expect(alarm.some((l) => l.startsWith('DESCRIPTION:'))).toBe(true)
  })

  it('UID와 UTC DTSTAMP가 있다', () => {
    const lines = unfold(build('2027-01-15'))
    expect(lines).toContain('UID:qa-uid@ipjuhae.com')
    expect(lines).toContain('DTSTAMP:20261221T050607Z')
    const generated = unfold(buildBalanceDayIcs({ date: '2027-01-15' }))
    expect(generated.find((l) => l.startsWith('UID:'))).toMatch(/^UID:.+@ipjuhae\.com$/)
  })

  it('기본 구조(VCALENDAR, VERSION, PRODID, VEVENT)를 갖춘다', () => {
    const lines = unfold(build('2027-01-15'))
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(lines).toContain('VERSION:2.0')
    expect(lines.some((l) => l.startsWith('PRODID:'))).toBe(true)
    expect(lines).toContain('BEGIN:VEVENT')
    expect(lines).toContain('END:VEVENT')
    expect(lines[lines.length - 2]).toBe('END:VCALENDAR')
  })

  it('한 줄이 75옥텟을 넘지 않는다', () => {
    const encoder = new TextEncoder()
    for (const line of build('2027-01-15').split('\r\n')) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75)
    }
  })

  it('제목과 설명에 금액이나 주소가 없다', () => {
    const text = unfold(build('2027-01-15'))
      .filter((l) => l.startsWith('SUMMARY:') || l.startsWith('DESCRIPTION:'))
      .join('\n')
    expect(text).not.toMatch(/\d+\s*(원|만원|억)/)
    expect(text).not.toMatch(/[시군구동로]\s*\d/)
  })

  it('잘못된 날짜는 만들지 않는다', () => {
    expect(() => build('2027-02-30')).toThrow()
    expect(() => build('20270115')).toThrow()
    expect(() => build('')).toThrow()
  })
})

describe('ics 도우미', () => {
  it('TEXT 값의 \\ ; , 줄바꿈을 이스케이프한다', () => {
    expect(escapeIcsText('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf')
  })

  it('긴 줄을 접을 때 한글 글자를 쪼개지 않는다', () => {
    const line = `DESCRIPTION:${'가'.repeat(60)}`
    const folded = foldIcsLine(line)
    expect(folded).toContain('\r\n ')
    expect(folded.replace(/\r\n /g, '')).toBe(line)
    const encoder = new TextEncoder()
    for (const part of folded.split('\r\n')) {
      expect(encoder.encode(part).length).toBeLessThanOrEqual(75)
    }
  })

  it('날짜 형식을 검사한다', () => {
    expect(isValidIsoDate('2028-02-29')).toBe(true)
    expect(isValidIsoDate('2027-02-29')).toBe(false)
    expect(isValidIsoDate('2027-13-01')).toBe(false)
    expect(isValidIsoDate('2027-1-1')).toBe(false)
  })
})
