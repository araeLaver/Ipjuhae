import { logger } from '@/lib/logger'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { query, queryOne } from '@/lib/db'
import { generateToken, setAuthCookie } from '@/lib/auth'
import { sendMagicLink } from '@/lib/email'
import { emailSchema } from '@/lib/validations'
import { User } from '@/types/database'
import { normalizeBaseUrl } from '@/lib/base-url'
import { safeRedirectPath } from '@/lib/safe-redirect'
import { trackServer } from '@/lib/analytics'

const requestBodySchema = z.object({
  email: emailSchema,
  // 로그인 뒤 돌아갈 내부 경로. 메일 링크에 실어 보내고, 열 때 다시 검사한다.
  redirect: z.string().max(512).optional(),
})

interface MagicLinkToken {
  id: number
  token: string
  email: string
  expires_at: Date
  used: boolean
}

/** 메일 링크와 링크를 연 뒤의 이동이 같은 공개 주소를 쓰게 한 곳에서 고른다. */
function publicOrigin(request: Request): string {
  return normalizeBaseUrl(
    process.env.NEXT_PUBLIC_BASE_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      `https://${request.headers.get('host')}`,
  )
}

// POST /api/auth/magic-link — 토큰 생성 + 이메일 발송
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const parsed = requestBodySchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || '유효하지 않은 이메일입니다' },
        { status: 400 }
      )
    }

    const { email } = parsed.data
    const redirect = safeRedirectPath(parsed.data.redirect)

    // 기존 미사용 토큰 만료 처리 (선택적 정리)
    await query(
      `UPDATE magic_link_tokens
         SET used = TRUE
       WHERE email = $1
         AND used = FALSE
         AND expires_at > NOW()`,
      [email]
    )

    // 새 토큰 생성
    const rows = await query<MagicLinkToken>(
      `INSERT INTO magic_link_tokens (email)
       VALUES ($1)
       RETURNING token`,
      [email]
    )

    const token = rows[0]?.token
    if (!token) {
      throw new Error('토큰 생성에 실패했습니다')
    }

    // 폴백 순서는 그대로 두고 끝 슬래시만 떼어낸다. 여기서 만든 주소는 메일로 나가서
    // 되돌릴 수 없으므로 `//`가 섞이면 안 된다.
    const baseUrl = publicOrigin(request)

    await sendMagicLink(email, token, baseUrl, redirect)

    return NextResponse.json({ success: true })
  } catch (error) {
    logger.error('Magic link POST error', { error })
    return NextResponse.json(
      { error: '이메일 발송 중 오류가 발생했습니다' },
      { status: 500 }
    )
  }
}

// GET /api/auth/magic-link?token=xxx — 토큰 검증 + JWT 발급
export async function GET(request: NextRequest) {
  // 운영 서버 뒤에서는 request.url 이 내부 주소(0.0.0.0:8000)일 수 있다. 공개 주소를 쓴다.
  // 메일 링크를 만든 POST 와 같은 순서로 고른다.
  const origin = publicOrigin(request)
  const back = safeRedirectPath(new URL(request.url).searchParams.get('redirect'))
  // 실패하면 이유를 보여 주는 /login 으로, 돌아갈 경로를 유지한 채 보낸다.
  const fail = (code: string) => {
    const url = new URL('/login', origin)
    url.searchParams.set('error', code)
    if (back) url.searchParams.set('redirect', back)
    return NextResponse.redirect(url)
  }
  try {
    const { searchParams } = new URL(request.url)
    const token = searchParams.get('token')

    if (!token) {
      return fail('magic_missing_token')
    }

    const magicToken = await queryOne<MagicLinkToken>(
      `SELECT * FROM magic_link_tokens
       WHERE token = $1`,
      [token]
    )

    if (!magicToken) {
      return fail('magic_invalid_token')
    }

    if (magicToken.used) {
      return fail('magic_token_used')
    }

    if (new Date(magicToken.expires_at) < new Date()) {
      return fail('magic_token_expired')
    }

    // 토큰 사용 처리
    await query(
      `UPDATE magic_link_tokens SET used = TRUE WHERE token = $1`,
      [token]
    )

    const email = magicToken.email

    // 유저 찾기 또는 생성
    let user = await queryOne<User>(
      `SELECT * FROM users WHERE email = $1`,
      [email]
    )

    if (!user) {
      // 신규 유저 자동 가입
      const newUsers = await query<User>(
        `INSERT INTO users (email, user_type)
         VALUES ($1, 'tenant')
         RETURNING *`,
        [email]
      )
      user = newUsers[0] ?? null
      // 예전 /auth/callback 경로처럼 신규 가입을 기록한다. 이메일은 이벤트에 담지 않는다.
      if (user) {
        await trackServer('user_signup', { userId: user.id, properties: { method: 'magic_link' } }).catch(() => {})
      }
    }

    if (!user) {
      return fail('magic_user_creation_failed')
    }

    const jwtToken = generateToken(user.id, user.user_type)
    await setAuthCookie(jwtToken)

    // 링크의 redirect 는 누구나 고칠 수 있으므로 내부 경로인지 다시 검사한다.
    const destination =
      back ??
      (user.user_type === 'landlord' ? '/landlord' :
      user.user_type === 'admin' ? '/admin' : '/profile')

    return NextResponse.redirect(new URL(destination, origin))
  } catch (error) {
    logger.error('Magic link GET error', { error })
    return fail('magic_server_error')
  }
}
