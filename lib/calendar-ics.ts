/**
 * 잔금일 캘린더 파일(.ics)을 브라우저에서 만든다. 서버를 호출하지 않는다.
 *
 * RFC 5545: 줄 끝은 CRLF, 한 줄은 75옥텟을 넘으면 접는다, TEXT 값은 \ ; , 줄바꿈을 이스케이프한다,
 * VEVENT에는 UID와 DTSTAMP가 있어야 한다.
 *
 * 일정 제목과 설명에는 주소나 금액을 넣지 않는다. 입력받는 값은 날짜 하나뿐이다.
 */

const CRLF = '\r\n'
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

export const BALANCE_DAY_SUMMARY = '잔금일: 등기부 다시 확인하기'
export const BALANCE_DAY_DESCRIPTION = [
  '잔금을 보내기 전에 인터넷등기소에서 등기부를 새로 떼어 보세요.',
  '입주해 보증금 진단(https://www.ipjuhae.com/check)에서 다시 분석하면 계약 전 기준과 비교할 수 있습니다.',
  '최종 확인은 원본 등기부로 직접 하세요.',
].join('\n')
export const BALANCE_DAY_ALARM = '내일은 잔금일입니다. 등기부를 새로 떼어 확인하세요.'
/** 하루 전 알림: 종일 일정 시작(당일 0시) 15시간 전 = 전날 오전 9시 */
export const BALANCE_DAY_ALARM_TRIGGER = '-PT15H'
export const BALANCE_DAY_FILENAME = 'ipjuhae-balance-day.ics'

/** YYYY-MM-DD 형식의 실제 있는 날짜인지 확인한다. */
export function isValidIsoDate(value: string): boolean {
  const m = ISO_DATE.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
}

function pad(n: number, len = 2): string {
  return String(n).padStart(len, '0')
}

function toIcsDate(date: Date): string {
  return `${pad(date.getUTCFullYear(), 4)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`
}

function toIcsDateTimeUtc(date: Date): string {
  return `${toIcsDate(date)}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
}

/** RFC 5545 3.3.11 TEXT 이스케이프 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

function utf8Length(char: string): number {
  const cp = char.codePointAt(0) ?? 0
  if (cp <= 0x7f) return 1
  if (cp <= 0x7ff) return 2
  if (cp <= 0xffff) return 3
  return 4
}

/** RFC 5545 3.1: 75옥텟마다 CRLF + 공백으로 접는다. 멀티바이트 글자는 쪼개지 않는다. */
export function foldIcsLine(line: string): string {
  const parts: string[] = []
  let current = ''
  let bytes = 0
  let limit = 75
  for (const char of line) {
    const len = utf8Length(char)
    if (bytes + len > limit) {
      parts.push(current)
      current = ''
      bytes = 0
      limit = 74 // 이어지는 줄은 앞의 공백 1옥텟을 뺀다
    }
    current += char
    bytes += len
  }
  parts.push(current)
  return parts.join(`${CRLF} `)
}

function createUid(now: Date): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2)}`
  return `${random}@ipjuhae.com`
}

export interface BalanceDayIcsOptions {
  /** YYYY-MM-DD */
  date: string
  now?: Date
  uid?: string
}

/** 잔금일 종일 일정과 하루 전 알림이 들어 있는 .ics 문자열을 만든다. */
export function buildBalanceDayIcs({ date, now = new Date(), uid }: BalanceDayIcsOptions): string {
  if (!isValidIsoDate(date)) throw new Error('잔금일 형식이 올바르지 않습니다.')
  const [y, m, d] = date.split('-').map(Number)
  const start = new Date(Date.UTC(y, m - 1, d))
  const end = new Date(Date.UTC(y, m - 1, d + 1))

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ipjuhae//contract-day//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid ?? createUid(now)}`,
    `DTSTAMP:${toIcsDateTimeUtc(now)}`,
    `DTSTART;VALUE=DATE:${toIcsDate(start)}`,
    `DTEND;VALUE=DATE:${toIcsDate(end)}`,
    `SUMMARY:${escapeIcsText(BALANCE_DAY_SUMMARY)}`,
    `DESCRIPTION:${escapeIcsText(BALANCE_DAY_DESCRIPTION)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(BALANCE_DAY_ALARM)}`,
    `TRIGGER:${BALANCE_DAY_ALARM_TRIGGER}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(foldIcsLine).join(CRLF) + CRLF
}

/** 잔금일 .ics 파일을 내려받게 한다. 서버 호출 없음. */
export function downloadBalanceDayIcs(date: string): void {
  const blob = new Blob([buildBalanceDayIcs({ date })], {
    type: 'text/calendar;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = BALANCE_DAY_FILENAME
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
