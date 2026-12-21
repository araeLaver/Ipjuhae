import { beforeEach, describe, expect, it, vi } from 'vitest'

const { query, sendEmail } = vi.hoisted(() => ({ query: vi.fn(), sendEmail: vi.fn() }))
vi.mock('@/lib/db', () => ({ query }))
vi.mock('@/lib/email', () => ({ sendEmail }))

import { cancelReminder, confirmationEmail, dispatchDueReminders, reminderEmail, saveReminder, seoulDate, validateReminderInput } from '@/lib/check-reminders'

// 2026-12-21 10:00 KST
const NOW = new Date('2026-12-21T01:00:00Z')

beforeEach(() => {
  query.mockReset()
  sendEmail.mockReset()
})

describe('입력 검사', () => {
  it('동의·이메일·날짜가 맞으면 통과하고 이메일은 소문자로', () => {
    expect(validateReminderInput({ email: 'A@B.co', balanceDay: '2026-12-23', consent: true }, NOW)).toEqual({
      ok: true, email: 'a@b.co', balanceDay: '2026-12-23',
    })
  })

  it('동의가 없거나, 내일 이전이거나, 1년 넘는 날짜는 거절', () => {
    expect(validateReminderInput({ email: 'a@b.co', balanceDay: '2026-12-23' }, NOW).ok).toBe(false)
    expect(validateReminderInput({ email: 'a@b.co', balanceDay: '2026-12-22', consent: true }, NOW).ok).toBe(false)
    expect(validateReminderInput({ email: 'a@b.co', balanceDay: '2027-12-22', consent: true }, NOW).ok).toBe(false)
    expect(validateReminderInput({ email: 'nope', balanceDay: '2026-12-23', consent: true }, NOW).ok).toBe(false)
    expect(validateReminderInput({ email: 'a@b.co', balanceDay: '2026/12/23', consent: true }, NOW).ok).toBe(false)
  })

  it('서울 날짜를 쓴다(UTC 15시 이후는 다음 날)', () => {
    expect(seoulDate(new Date('2026-12-21T15:30:00Z'))).toBe('2026-12-22')
  })
})

describe('저장과 취소', () => {
  it('잔금일 하루 전을 알림 날짜로 저장하고, 금액·주소 칸은 없다', async () => {
    query.mockResolvedValueOnce([{ cancel_token: 'tok' }]).mockResolvedValueOnce([])
    expect(await saveReminder('a@b.co', '2026-12-23')).toBe('tok')
    expect(await saveReminder('a@b.co', '2026-12-23')).toBeNull()
    const [sql, params] = query.mock.calls[0]
    expect(sql).toContain('($2::date - 1)')
    expect(params.slice(0, 2)).toEqual(['a@b.co', '2026-12-23'])
    expect(params[2]).toMatch(/^[A-Za-z0-9_-]{32}$/)
  })

  it('형식이 틀린 토큰은 DB를 건드리지 않는다', async () => {
    expect(await cancelReminder("x' OR 1=1")).toBe(false)
    expect(query).not.toHaveBeenCalled()
  })
})

describe('발송', () => {
  it('오늘 보낼 것만 보내고, 보낸 행은 지우고, 실패한 행은 남긴다', async () => {
    let selects = 0
    query.mockImplementation(async (sql: string) =>
      sql.trim().startsWith('SELECT') && selects++ === 0
        ? [{ id: 'r1', email: 'a@b.co', cancel_token: 'tok1' }, { id: 'r2', email: 'c@d.co', cancel_token: 'tok2' }]
        : []
    )
    sendEmail.mockResolvedValueOnce({ success: true }).mockResolvedValueOnce({ success: false })

    const result = await dispatchDueReminders('https://www.example.test', NOW)

    expect(result).toEqual({ date: '2026-12-21', due: 2, sent: 1, failed: 1 })
    const deletes = query.mock.calls.filter(([sql]) => String(sql).startsWith('DELETE FROM check_reminders WHERE id'))
    expect(deletes.map(([, p]) => p)).toEqual([['r1']])
    expect(query.mock.calls[0][0]).toContain('remind_on < $1::date')
    expect(sendEmail.mock.calls[0][0].idempotencyKey).toBe('check-reminder-r1')
  })

  it('500건을 넘어도 끝까지 읽고, 실패한 행을 다시 읽지 않는다', async () => {
    const page = (start: number, n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `id-${String(start + i).padStart(4, '0')}`, email: 'x@y.co', cancel_token: 't' }))
    const pages = [page(0, 500), page(500, 3)]
    query.mockImplementation(async (sql: string) => (sql.trim().startsWith('SELECT') ? pages.shift() ?? [] : []))
    sendEmail.mockResolvedValue({ success: false })
    const result = await dispatchDueReminders('https://www.example.test', NOW)
    expect(result).toMatchObject({ due: 503, sent: 0, failed: 503 })
    const selects = query.mock.calls.filter(([sql]) => String(sql).trim().startsWith('SELECT'))
    expect(selects[1][1]).toEqual(['2026-12-21', 'id-0499'])
  })

  it('확인 메일에 취소 링크와 잔금일이 있다', () => {
    const mail = confirmationEmail('https://www.example.test', 'tok9', '2027-01-10')
    expect(mail.text).toContain('https://www.example.test/api/check-reminders/cancel?token=tok9')
    expect(mail.text).toContain('2027-01-10')
  })

  it('메일에 점검·체크리스트·취소 링크가 있다', () => {
    const mail = reminderEmail('https://www.example.test', 'tok1')
    expect(mail.text).toContain('https://www.example.test/check?from=reminder')
    expect(mail.text).toContain('https://www.example.test/tools/contract-day?from=reminder')
    expect(mail.text).toContain('https://www.example.test/api/check-reminders/cancel?token=tok1')
  })
})
