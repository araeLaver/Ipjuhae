import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { saveReminder, validateReminderInput } from '@/lib/check-reminders'
import { checkRemindersEnabled } from '@/lib/check-reminders-flag'

// GET /api/check-reminders — 화면이 기능 켜짐 여부만 묻는다.
export async function GET() {
  return NextResponse.json({ enabled: checkRemindersEnabled() }, { headers: { 'Cache-Control': 'no-store' } })
}

// POST /api/check-reminders — 잔금일 전날 알림 신청. 이메일과 날짜만 받는다.
export async function POST(request: Request) {
  if (!checkRemindersEnabled()) {
    return NextResponse.json({ error: '아직 준비 중인 기능입니다.' }, { status: 404 })
  }
  const limited = rateLimit(`check-reminder:${getClientIp(request)}`, { limit: 5, windowMs: 10 * 60_000 })
  if (!limited.success) {
    return NextResponse.json({ error: '잠시 후 다시 시도해 주세요.' }, { status: 429 })
  }
  const body = await request.json().catch(() => null)
  const input = validateReminderInput(body)
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 })
  try {
    await saveReminder(input.email, input.balanceDay)
    // 이미 신청한 주소인지 알려 주지 않는다(남의 신청 여부를 알아낼 수 없게).
    return NextResponse.json({ ok: true })
  } catch (error) {
    logger.error('[check-reminders] save failed', { error })
    return NextResponse.json({ error: '신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 500 })
  }
}
