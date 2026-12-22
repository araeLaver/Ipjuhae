import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { saveReminder, cancelReminder, dispatchDueReminders } = vi.hoisted(() => ({
  saveReminder: vi.fn(), cancelReminder: vi.fn(), dispatchDueReminders: vi.fn(),
}))
vi.mock('@/lib/check-reminders', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/check-reminders')>()),
  saveReminder, cancelReminder, dispatchDueReminders,
}))
vi.mock('@/lib/db', () => ({ query: vi.fn() }))
const { sendEmail } = vi.hoisted(() => ({ sendEmail: vi.fn() }))
vi.mock('@/lib/email', () => ({ sendEmail }))

import { GET as enabledGET, POST } from '@/app/api/check-reminders/route'
import { GET as cancelGET } from '@/app/api/check-reminders/cancel/route'
import { GET as cronGET } from '@/app/api/cron/check-reminders/route'

let ip = 0
const post = (body: unknown) =>
  POST(new Request('http://localhost/api/check-reminders', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++ip}` },
    body: JSON.stringify(body),
  }))

function future(days: number) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(Date.now() + days * 86_400_000))
}

beforeEach(() => {
  saveReminder.mockReset(); cancelReminder.mockReset(); dispatchDueReminders.mockReset(); sendEmail.mockReset()
  sendEmail.mockResolvedValue({ success: true })
})
afterEach(() => vi.unstubAllEnvs())

describe('신청', () => {
  it('꺼져 있으면 저장하지 않고 404, 화면에는 enabled:false', async () => {
    expect((await post({ email: 'a@b.co', balanceDay: future(5), consent: true })).status).toBe(404)
    expect(saveReminder).not.toHaveBeenCalled()
    expect(await (await enabledGET()).json()).toEqual({ enabled: false })
  })

  it('켜져 있으면 이메일과 날짜만 저장한다(금액이 와도 쓰지 않는다)', async () => {
    vi.stubEnv('CHECK_REMINDERS_ENABLED', 'true')
    const res = await post({ email: 'a@b.co', balanceDay: future(5), consent: true, depositManwon: 30000 })
    expect(res.status).toBe(200)
    expect(saveReminder).toHaveBeenCalledWith('a@b.co', future(5))
  })

  it('새로 저장됐을 때만 취소 링크가 든 확인 메일을 보내고, 메일이 실패해도 신청은 성공', async () => {
    vi.stubEnv('CHECK_REMINDERS_ENABLED', 'true')
    saveReminder.mockResolvedValueOnce('tok123').mockResolvedValueOnce(null)
    sendEmail.mockRejectedValueOnce(new Error('down'))
    expect((await post({ email: 'a@b.co', balanceDay: future(5), consent: true })).status).toBe(200)
    expect(sendEmail.mock.calls[0][0].text).toContain('/api/check-reminders/cancel?token=tok123')
    expect((await post({ email: 'a@b.co', balanceDay: future(5), consent: true })).status).toBe(200)
    expect(sendEmail).toHaveBeenCalledTimes(1)
  })

  it('동의가 없으면 400', async () => {
    vi.stubEnv('CHECK_REMINDERS_ENABLED', 'true')
    expect((await post({ email: 'a@b.co', balanceDay: future(5) })).status).toBe(400)
  })
})

describe('취소', () => {
  it('토큰이 맞든 틀리든 같은 화면으로 보낸다', async () => {
    cancelReminder.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    for (const t of ['good', 'bad']) {
      const res = await cancelGET(new Request(`http://localhost/api/check-reminders/cancel?token=${t}`))
      expect(new URL(res.headers.get('location')!).search).toBe('?reminder=cancelled')
    }
  })
})

describe('cron', () => {
  it('비밀값이 없으면 401, 꺼져 있으면 보내지 않는다', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret')
    expect((await cronGET(new Request('http://localhost/api/cron/check-reminders'))).status).toBe(401)
    const res = await cronGET(new Request('http://localhost/api/cron/check-reminders', { headers: { authorization: 'Bearer s3cret' } }))
    expect(await res.json()).toEqual({ ok: true, enabled: false })
    expect(dispatchDueReminders).not.toHaveBeenCalled()
  })

  it('켜져 있으면 운영 주소로 보낸다', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret')
    vi.stubEnv('CHECK_REMINDERS_ENABLED', 'true')
    vi.stubEnv('NEXT_PUBLIC_BASE_URL', 'https://www.example.test/')
    dispatchDueReminders.mockResolvedValue({ date: 'd', due: 0, sent: 0, failed: 0 })
    await cronGET(new Request('http://localhost/api/cron/check-reminders', { headers: { authorization: 'Bearer s3cret' } }))
    expect(dispatchDueReminders).toHaveBeenCalledWith('https://www.example.test')
  })
})
