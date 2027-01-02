import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { logger } from '@/lib/logger'
import {
  loadReviewRequest,
  ReviewTargetError,
  reviewRequestsEnabled,
  saveRequestedReviews,
  submitSchema,
} from '@/lib/review-requests'

type Ctx = { params: Promise<{ token: string }> }

const NO_STORE = { 'Cache-Control': 'no-store' }

/** 평가 대상(역할 이름)과 내가 전에 남긴 별점. 상대방 사용자 ID·이름은 내보내지 않는다. */
export async function GET(_request: Request, { params }: Ctx) {
  if (!reviewRequestsEnabled()) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다' }, { status: 401 })
  const { token } = await params
  try {
    const result = await loadReviewRequest(token, user.id)
    if (result.status === 'not_found') return NextResponse.json({ error: '평가 요청을 찾을 수 없어요' }, { status: 404 })
    if (result.status === 'forbidden') return NextResponse.json({ error: '이 평가 요청을 받은 계정으로 로그인해 주세요' }, { status: 403 })
    return NextResponse.json({ targets: result.request.targets }, { headers: NO_STORE })
  } catch (error) {
    logger.error('[reviews/request] load failed', { error })
    return NextResponse.json({ error: '잠시 후 다시 시도해 주세요' }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: Ctx) {
  if (!reviewRequestsEnabled()) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다' }, { status: 401 })
  const { token } = await params

  const body = await request.json().catch(() => null)
  const parsed = submitSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || '입력값을 확인해 주세요' }, { status: 400 })
  }

  try {
    const result = await loadReviewRequest(token, user.id)
    if (result.status === 'not_found') return NextResponse.json({ error: '평가 요청을 찾을 수 없어요' }, { status: 404 })
    if (result.status === 'forbidden') return NextResponse.json({ error: '이 평가 요청을 받은 계정으로 로그인해 주세요' }, { status: 403 })
    const saved = await saveRequestedReviews(result.request, parsed.data)
    logger.info('[reviews/request] saved', { reviewerId: user.id, count: saved })
    return NextResponse.json({ ok: true, saved }, { headers: NO_STORE })
  } catch (error) {
    if (error instanceof ReviewTargetError) {
      return NextResponse.json({ error: '지금은 평가할 수 없는 대상이 있어요. 새로고침해 주세요' }, { status: 400 })
    }
    logger.error('[reviews/request] save failed', { error })
    return NextResponse.json({ error: '저장하지 못했어요. 잠시 후 다시 시도해 주세요' }, { status: 500 })
  }
}
