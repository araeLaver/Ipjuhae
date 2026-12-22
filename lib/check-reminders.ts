/**
 * 보증금 점검 뒤 "잔금일 전날 등기부 다시 확인" 알림.
 *
 * 계정 없이 쓰는 기능이다. 이메일·잔금일·해지 토큰만 저장하고, 메일을 보내면 행을 지운다.
 * 점검에 넣은 금액이나 주소는 받지도 저장하지도 않는다.
 */
import { randomBytes } from 'crypto'
import { query } from '@/lib/db'
import { sendEmail } from '@/lib/email'
import { emailSchema } from '@/lib/validations'
import { logger } from '@/lib/logger'

export const MAX_DAYS_AHEAD = 365

/** 서울 기준 날짜 문자열(YYYY-MM-DD). */
export function seoulDate(now: Date = new Date(), addDays = 0): string {
  const shifted = new Date(now.getTime() + addDays * 86_400_000)
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(shifted)
}

export type ReminderInputResult =
  | { ok: true; email: string; balanceDay: string }
  | { ok: false; error: string }

/** 잔금일은 내일부터 1년 안쪽만 받는다. 알림은 그 전날 나간다. */
export function validateReminderInput(body: unknown, now: Date = new Date()): ReminderInputResult {
  const source = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  if (source.consent !== true) return { ok: false, error: '알림 메일 수신에 동의해 주세요.' }
  const email = emailSchema.safeParse(source.email)
  if (!email.success) return { ok: false, error: '이메일 주소를 확인해 주세요.' }
  const day = typeof source.balanceDay === 'string' ? source.balanceDay : ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) {
    return { ok: false, error: '잔금일을 선택해 주세요.' }
  }
  if (day <= seoulDate(now, 1) || day > seoulDate(now, MAX_DAYS_AHEAD)) {
    return { ok: false, error: '잔금일은 모레부터 1년 안의 날짜로 선택해 주세요.' }
  }
  return { ok: true, email: email.data.toLowerCase(), balanceDay: day }
}

/**
 * 같은 이메일·같은 날짜는 한 번만 저장한다. 해지 토큰은 무작위 값이다.
 * 새로 저장했을 때만 토큰을 돌려준다(이미 있으면 null — 확인 메일을 다시 보내지 않는다).
 */
export async function saveReminder(email: string, balanceDay: string): Promise<string | null> {
  const token = randomBytes(24).toString('base64url')
  const rows = await query<{ cancel_token: string }>(
    `INSERT INTO check_reminders (email, remind_on, cancel_token)
     VALUES ($1, ($2::date - 1), $3)
     ON CONFLICT (email, remind_on) DO NOTHING
     RETURNING cancel_token`,
    [email, balanceDay, token]
  )
  return rows[0]?.cancel_token ?? null
}

/** 신청 직후 확인 메일. 알림 전에도 취소할 수 있게 취소 링크를 담는다. */
export function confirmationEmail(baseUrl: string, token: string, balanceDay: string) {
  const cancelUrl = `${baseUrl}/api/check-reminders/cancel?token=${token}`
  const text = [
    `잔금일(${balanceDay}) 전날, 등기부를 다시 확인하라는 메일을 한 번 보내 드립니다.`,
    '알림을 보낸 뒤에는 이메일 주소를 지웁니다.',
    '',
    `신청하지 않았거나 받고 싶지 않으면: ${cancelUrl}`,
  ].join('\n')
  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #262220;">
      <h2 style="margin:0 0 12px;">잔금일 알림을 신청했습니다</h2>
      <p>잔금일(${balanceDay}) 전날, 등기부를 다시 확인하라는 메일을 한 번 보내 드립니다.</p>
      <p>알림을 보낸 뒤에는 이메일 주소를 지웁니다.</p>
      <p style="margin-top:24px;color:#8a817a;font-size:12px;">신청하지 않았거나 받고 싶지 않으면 <a href="${cancelUrl}" style="color:#8a817a;">알림 취소</a></p>
    </div>`
  return { subject: '[입주해] 잔금일 알림을 신청했습니다', text, html }
}

export async function cancelReminder(token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return false
  const rows = await query<{ id: string }>(
    `DELETE FROM check_reminders WHERE cancel_token = $1 RETURNING id`,
    [token]
  )
  return rows.length > 0
}

interface DueRow {
  id: string
  email: string
  cancel_token: string
}

export function reminderEmail(baseUrl: string, token: string) {
  const checkUrl = `${baseUrl}/check?from=reminder`
  const dayUrl = `${baseUrl}/tools/contract-day?from=reminder`
  const cancelUrl = `${baseUrl}/api/check-reminders/cancel?token=${token}`
  const text = [
    '내일이 잔금일입니다.',
    '잔금을 보내기 전에 등기부를 한 번 더 떼어 보고, 계약할 때와 달라진 곳이 없는지 확인하세요.',
    '특히 새 근저당·가압류·소유자 변경이 생겼는지 보세요.',
    '',
    `보증금 다시 점검하기: ${checkUrl}`,
    `잔금일 체크리스트: ${dayUrl}`,
    '',
    `이 알림은 한 번만 보내고, 보낸 뒤 이메일 주소를 지웁니다. 받고 싶지 않으면: ${cancelUrl}`,
  ].join('\n')
  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #262220;">
      <h2 style="margin:0 0 12px;">내일이 잔금일입니다</h2>
      <p>잔금을 보내기 전에 등기부를 한 번 더 떼어 보고, 계약할 때와 달라진 곳이 없는지 확인하세요.</p>
      <p>특히 <strong>새 근저당·가압류·소유자 변경</strong>이 생겼는지 보세요.</p>
      <p><a href="${checkUrl}" style="display:inline-block;padding:12px 20px;background:#18342E;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">보증금 다시 점검하기</a></p>
      <p><a href="${dayUrl}">잔금일 체크리스트 보기</a></p>
      <p style="margin-top:24px;color:#8a817a;font-size:12px;">이 알림은 한 번만 보내고, 보낸 뒤 이메일 주소를 지웁니다. <a href="${cancelUrl}" style="color:#8a817a;">알림 취소</a></p>
    </div>`
  return { subject: '[입주해] 내일 잔금일, 등기부를 다시 확인하세요', text, html }
}

const BATCH = 500

/**
 * 오늘(서울 기준) 보낼 알림을 보내고 지운다.
 * 실패한 행은 남긴다. cron 이 같은 날 03:00·09:00 KST 두 번 돌므로 두 번째 실행에서 다시 시도한다.
 * 날짜가 지난 행(잔금일 당일 이후)은 보내지 않고 지운다.
 */
export async function dispatchDueReminders(baseUrl: string, now: Date = new Date()) {
  const today = seoulDate(now)
  await query(`DELETE FROM check_reminders WHERE remind_on < $1::date`, [today])
  let sent = 0
  let failed = 0
  let total = 0
  // id 순서로 끝까지 읽는다. 실패한 행이 남아도 같은 행을 다시 읽지 않는다.
  let after = '00000000-0000-0000-0000-000000000000'
  for (;;) {
    const due = await query<DueRow>(
      `SELECT id, email, cancel_token FROM check_reminders
       WHERE remind_on = $1::date AND id > $2::uuid
       ORDER BY id LIMIT ${BATCH}`,
      [today, after]
    )
    if (due.length === 0) break
    total += due.length
    after = due[due.length - 1].id
    for (const row of due) {
      const mail = reminderEmail(baseUrl, row.cancel_token)
      const result = await sendEmail({ to: row.email, ...mail, idempotencyKey: `check-reminder-${row.id}` }).catch((error) => {
        logger.error('[check-reminders] send failed', { error })
        return { success: false as const }
      })
      if (result.success) {
        await query(`DELETE FROM check_reminders WHERE id = $1`, [row.id])
        sent++
      } else {
        failed++
      }
    }
    if (due.length < BATCH) break
  }
  return { date: today, due: total, sent, failed }
}
