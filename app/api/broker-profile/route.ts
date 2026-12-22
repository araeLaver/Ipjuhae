import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { logger } from '@/lib/logger'
import {
  brokerProfilesEnabled,
  brokerProfileUpdateSchema,
  getOwnBrokerProfile,
  MissingDisplayNameError,
  saveOwnBrokerProfile,
} from '@/lib/broker-profiles'

// 플래그를 요청마다 읽는다(빌드 시점 값으로 굳지 않게).
export const dynamic = 'force-dynamic'

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

type Gate = { error: NextResponse } | { userId: string }

async function requireBroker(): Promise<Gate> {
  if (!brokerProfilesEnabled()) return { error: json({ error: 'Not found' }, 404) }
  const user = await getCurrentUser()
  if (!user) return { error: json({ error: '로그인이 필요합니다' }, 401) }
  // types/database.ts 의 user_type 유니온에 아직 'broker'가 없어 문자열로 비교한다.
  if (String(user.user_type) !== 'broker') {
    return { error: json({ error: '공인중개사 계정만 사용할 수 있습니다' }, 403) }
  }
  return { userId: user.id }
}

export async function GET() {
  const gate = await requireBroker()
  if ('error' in gate) return gate.error
  try {
    return json({ profile: await getOwnBrokerProfile(gate.userId) })
  } catch (error) {
    logger.error('중개사 공개 프로필 조회 실패', { error })
    return json({ error: '공개 프로필을 불러오지 못했습니다' }, 500)
  }
}

export async function PATCH(request: Request) {
  const gate = await requireBroker()
  if ('error' in gate) return gate.error
  const parsed = brokerProfileUpdateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? '입력값을 확인해 주세요' }, 400)
  }
  try {
    return json({ profile: await saveOwnBrokerProfile(gate.userId, parsed.data) })
  } catch (error) {
    if (error instanceof MissingDisplayNameError) return json({ error: '표시명을 입력해 주세요' }, 400)
    logger.error('중개사 공개 프로필 저장 실패', { error })
    return json({ error: '공개 프로필을 저장하지 못했습니다' }, 500)
  }
}
