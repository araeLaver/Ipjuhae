import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { cancelReminder } from '@/lib/check-reminders'

// GET /api/check-reminders/cancel?token=… — 메일의 "알림 취소" 링크. 행을 지운다.
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token') ?? ''
  let state = 'done'
  try {
    await cancelReminder(token)
  } catch (error) {
    logger.error('[check-reminders] cancel failed', { error })
    state = 'error'
  }
  // 토큰이 맞았는지는 알려 주지 않는다. 없는 토큰도 "취소됨"으로 보인다(이미 보냈거나 취소한 경우).
  return NextResponse.redirect(new URL(`/check?reminder=${state === 'done' ? 'cancelled' : 'error'}`, request.url))
}
