import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { normalizeBaseUrl } from '@/lib/base-url'
import { dispatchDueReminders } from '@/lib/check-reminders'
import { checkRemindersEnabled } from '@/lib/check-reminders-flag'

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!checkRemindersEnabled()) return NextResponse.json({ ok: true, enabled: false })
  try {
    const baseUrl = normalizeBaseUrl(
      process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
    )
    const result = await dispatchDueReminders(baseUrl)
    return NextResponse.json({ ok: true, ...result }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    logger.error('[cron/check-reminders] failed', { error })
    return NextResponse.json({ error: 'Reminder dispatch unavailable' }, { status: 503 })
  }
}
