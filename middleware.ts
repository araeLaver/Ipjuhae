import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis/cloudflare'
import { contractTalkReturnPath } from '@/lib/safe-redirect'
import { getRequestContext } from '@/lib/request-context'
import { safeRedirectPath } from '@/lib/safe-redirect'

/**
 * 색인 대상 호스트는 하나다 (`www.ipjuhae.com`).
 *
 * 지금은 `www.ipjuhae.com`, `ipjuhae.com`, `ipjuhae-production.fly.dev` 세 주소가
 * 같은 바이트를 서빙한다. canonical 태그를 붙여도 크롤러가 apex 주소로 들어오면
 * 링크·사이트맵이 갈라지고 Search Console 에는 같은 내용의 문서가 세 벌로 쌓인다.
 * 그래서 호스트 자체를 하나로 모은다.
 *
 * 값을 환경변수(`NEXT_PUBLIC_APP_URL`)에서 읽지 않는 이유: 이 값이 잘못 세워진
 * 배포에서 미들웨어가 통째로 리다이렉트 루프를 만들 수 있고, 미들웨어는 Edge라
 * 장애가 나면 전면 장애다. 운영 도메인은 바뀌지 않는 값이므로 상수로 둔다.
 */
const CANONICAL_HOST = 'www.ipjuhae.com'
const APEX_HOST = 'ipjuhae.com'

/**
 * 호스트 정규화에서 빼는 경로.
 *
 * - `/api`: 서버 간 호출·모바일 앱 클라이언트는 호스트를 신경 쓰지 않는다.
 *   여기서 3xx를 내면 POST 본문이 사라지거나 fetch가 리다이렉트를 따라가며
 *   인증 헤더를 떨어뜨린다.
 * - `/.well-known`, `/_next`: 플랫폼·프레임워크 경로.
 * - `/health`: 업타임/헬스체크.
 */
function isHostAgnosticPath(pathname: string): boolean {
  return (
    pathname.startsWith('/api') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/.well-known') ||
    pathname === '/health' ||
    pathname.startsWith('/health/')
  )
}

/**
 * Edge Runtime에서는 jsonwebtoken을 사용할 수 없으므로
 * Web Crypto API를 사용하여 JWT HS256 서명을 검증합니다.
 */
async function verifyAndDecodeJwt(
  token: string
): Promise<{ userId: string; userType?: string } | null> {
  try {
    const secret = process.env.JWT_SECRET
    const effectiveSecret = secret
      ? secret
      : process.env.NODE_ENV === 'production'
        ? null
        : 'dev-only-secret-do-not-use-in-production'

    if (!effectiveSecret) return null
    return decodeWithSecret(token, effectiveSecret)
  } catch {
    return null
  }
}

async function decodeWithSecret(
  token: string,
  secret: string
): Promise<{ userId: string; userType?: string } | null> {
  const parts = token.split('.')
  if (parts.length !== 3) return null

  const [header, payload, signature] = parts

  // 헤더 검증: HS256만 허용
  try {
    const headerJson = JSON.parse(atob(header.replace(/-/g, '+').replace(/_/g, '/')))
    if (headerJson.alg !== 'HS256') return null
  } catch {
    return null
  }

  // 만료 시간 확인
  let payloadData: { userId: string; userType?: string; exp?: number }
  try {
    payloadData = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
    if (!payloadData.exp || payloadData.exp * 1000 < Date.now()) return null
  } catch {
    return null
  }

  // 서명 검증
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  )

  const data = encoder.encode(`${header}.${payload}`)
  const sig = Uint8Array.from(
    atob(signature.replace(/-/g, '+').replace(/_/g, '/')),
    (c) => c.charCodeAt(0)
  )

  const valid = await crypto.subtle.verify('HMAC', key, sig, data)
  if (!valid) return null

  return { userId: payloadData.userId, userType: payloadData.userType }
}

// ── Rate Limiting: Redis (분산) or 인메모리 (폴백) ────────────────────
const useRedis = !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)

const apiLimiter = useRedis
  ? new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(60, '1 m'),
      prefix: 'rl:api',
      analytics: true,
    })
  : null

const authLimiter = useRedis
  ? new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(10, '1 m'),
      prefix: 'rl:auth',
      analytics: true,
    })
  : null

/** 인메모리 Rate Limit 폴백 (Redis 미설정 시) */
const rateLimitStore = new Map<string, { count: number; resetAt: number }>()

function checkRateLimitLocal(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const entry = rateLimitStore.get(key)

  if (!entry || entry.resetAt < now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }

  if (entry.count >= limit) return false

  entry.count++
  return true
}

async function checkRateLimit(
  key: string,
  isAuth: boolean
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const limiter = isAuth ? authLimiter : apiLimiter
  if (limiter) {
    const { success, reset } = await limiter.limit(key)
    if (!success) {
      const retryAfter = Math.ceil((reset - Date.now()) / 1000)
      return { allowed: false, retryAfter: Math.max(1, retryAfter) }
    }
    return { allowed: true }
  }
  // 인메모리 폴백
  const limit = isAuth ? 10 : 60
  const allowed = checkRateLimitLocal(key, limit, 60_000)
  return { allowed, retryAfter: 60 }
}

/**
 * `lib/rate-limit.ts`의 `getClientIp`와 같은 이유로 `fly-client-ip`를 먼저 본다.
 * `x-forwarded-for` 맨 앞 값은 클라이언트가 위조할 수 있어 rate limit 키로 쓰면
 * 한도가 무력화된다. 자세한 근거는 그 함수 주석 참고.
 *
 * 여기서 lib을 import하지 않고 같은 로직을 두는 이유: middleware는 Edge 런타임이라
 * 모듈 하나를 잘못 끌어오면 전면 장애가 된다(과거 `jsonwebtoken` 사례).
 * 헤더 한 줄을 읽는 코드라 중복을 감수한다.
 */
function getIp(request: NextRequest): string {
  const flyClientIp = request.headers.get('fly-client-ip')
  if (flyClientIp) return flyClientIp.trim()
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  const real = request.headers.get('x-real-ip')
  if (real) return real
  return '127.0.0.1'
}

/** CSRF: mutation 요청에 대해 Origin 헤더를 검증합니다 */
function checkCsrf(request: NextRequest): boolean {
  const method = request.method
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
  if (!isMutation) return true

  // 서버 간 핑은 별도 Bearer secret만 인증한다. 쿠키 인증을 사용하지 않는다.
  if (method === 'POST' && request.nextUrl.pathname === '/api/ops/heartbeat') return true

  // 모바일 앱(커스텀 헤더 사용) API 요청은 CSRF 검증 우회
  if (request.headers.get('x-mobile-client') === 'true') {
    return true
  }

  // 개발 환경에서는 origin 검사 완화
  if (process.env.NODE_ENV !== 'production') return true

  // Same-origin is the real CSRF invariant: the Origin/Referer host must match
  // the host the request actually arrived on. Comparing to the request's own
  // Host header (plus NEXT_PUBLIC_APP_URL) tolerates www/non-www and any
  // canonical domain — the previous exact NEXT_PUBLIC_APP_URL match rejected
  // legitimate same-origin requests whenever www/non-www differed.
  const stripWww = (h: string | null | undefined): string | null => (h ? h.replace(/^www\./, '') : null)
  const hostOf = (u: string | null | undefined): string | null => {
    if (!u) return null
    try {
      return new URL(u).host
    } catch {
      return null
    }
  }

  const allowedHosts = new Set(
    [stripWww(request.headers.get('host')), stripWww(hostOf(process.env.NEXT_PUBLIC_APP_URL))].filter(
      (h): h is string => Boolean(h)
    )
  )

  const origin = request.headers.get('origin')
  const referer = request.headers.get('referer')
  if (origin) {
    const h = stripWww(hostOf(origin))
    return h != null && allowedHosts.has(h)
  }
  if (referer) {
    const h = stripWww(hostOf(referer))
    return h != null && allowedHosts.has(h)
  }

  return false
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const ip = getIp(request)
  const { requestId, traceId } = getRequestContext(request)

  // 공개 호스트는 `host` 헤더에서 읽는다. `server.js`가 Next를 `0.0.0.0:8000`으로
  // 띄우므로 운영에서 `request.url`·`nextUrl`의 호스트는 항상 그 바인드 주소다.
  // `nextUrl.hostname`으로 판정하면 아래 조건이 한 번도 참이 되지 않는다.
  const hostname = (request.headers.get('host') ?? request.nextUrl.host)
    .toLowerCase()
    .replace(/:\d+$/, '')

  // ── 호스트 정규화: apex → www (308) ────────────────────────────
  // GET/HEAD만 옮긴다. POST/PUT은 308이 메서드를 보존해도 fetch·프록시가
  // 리다이렉트를 따라가며 본문을 잃는 경우가 있어, 사람이 주소창으로 여는
  // 요청만 대상으로 한다. (API 경로는 위 isHostAgnosticPath에서 제외)
  if (
    hostname === APEX_HOST &&
    (request.method === 'GET' || request.method === 'HEAD') &&
    !isHostAgnosticPath(pathname)
  ) {
    // `request.url`을 고쳐 쓰지 않는다. `URL.host`에 포트 없는 값을 넣으면 기존
    // 포트가 남아 `https://www.ipjuhae.com:8000/...`이 된다.
    const target = new URL(`https://${CANONICAL_HOST}`)
    target.pathname = pathname
    target.search = search
    const redirect = NextResponse.redirect(target, 308)
    redirect.headers.set('x-request-id', requestId)
    redirect.headers.set('x-trace-id', traceId)
    redirect.headers.set('Cache-Control', 'no-store')
    return redirect
  }

  // ── 잘못된 Server Action 요청 차단 (봇/스캐너 방어) ─────────────
  if (request.headers.get('next-action')) {
    const blocked = NextResponse.json(
      { error: 'Server Actions are not supported', request_id: requestId, trace_id: traceId },
      { status: 400 }
    )
    blocked.headers.set('x-request-id', requestId)
    blocked.headers.set('x-trace-id', traceId)
    blocked.headers.set('Retry-After', '0')
    blocked.headers.set('Cache-Control', 'no-store')
    return blocked
  }

  // ── Rate Limiting (Redis 분산 or 인메모리 폴백) ─────────────────
  if (pathname.startsWith('/api/auth')) {
    const { allowed, retryAfter } = await checkRateLimit(`auth:${ip}`, true)
    if (!allowed) {
      // 한도 검사는 OAuth 시작에도 적용한다. 브라우저만 지속 안내로 복구한다.
      const isOAuthNavigation = request.method === 'GET'
        && /^\/api\/auth\/social\/(kakao|naver|google)$/.test(pathname)
        && request.headers.get('accept')?.split(',').some((type) => type.trim().split(';')[0] === 'text/html')
      if (isOAuthNavigation) {
        const login = new URL('/login', request.url)
        login.searchParams.set('error', 'oauth_unavailable')
        const redirectTo = safeRedirectPath(request.nextUrl.searchParams.get('redirect'))
        if (redirectTo) login.searchParams.set('redirect', redirectTo)
        const response = NextResponse.redirect(login, 303)
        response.headers.set('Retry-After', String(retryAfter ?? 60))
        response.headers.set('Vary', 'Accept')
        response.headers.set('Cache-Control', 'no-store')
        response.headers.set('x-request-id', requestId)
        response.headers.set('x-trace-id', traceId)
        return response
      }
      const response = NextResponse.json(
        {
          error: '요청 한도 초과',
          code: 'RATE_LIMIT_EXCEEDED',
          request_id: requestId,
          trace_id: traceId,
        },
        { status: 429, headers: { 'Retry-After': String(retryAfter ?? 60) } }
      )
      response.headers.set('x-request-id', requestId)
      response.headers.set('x-trace-id', traceId)
      response.headers.set('Cache-Control', 'no-store')
      return response
    }
  } else if (pathname.startsWith('/api/')) {
    const { allowed, retryAfter } = await checkRateLimit(`api:${ip}`, false)
    if (!allowed) {
      const response = NextResponse.json(
        {
          error: '요청 한도 초과',
          code: 'RATE_LIMIT_EXCEEDED',
          request_id: requestId,
          trace_id: traceId,
        },
        { status: 429, headers: { 'Retry-After': String(retryAfter ?? 60) } }
      )
      response.headers.set('x-request-id', requestId)
      response.headers.set('x-trace-id', traceId)
      response.headers.set('Cache-Control', 'no-store')
      return response
    }
  }

  // ── CSRF Protection ─────────────────────────────────────────────
  if (pathname.startsWith('/api/')) {
    const csrfValid = checkCsrf(request)
    if (!csrfValid) {
      const response = NextResponse.json(
        {
          error: 'CSRF 검증 실패',
          code: 'CSRF_INVALID',
          request_id: requestId,
          trace_id: traceId,
        },
        { status: 403 }
      )
      response.headers.set('x-request-id', requestId)
      response.headers.set('x-trace-id', traceId)
      response.headers.set('Cache-Control', 'no-store')
      return response
    }
  }

  const authHeader = request.headers.get('authorization')
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null
  const cookieToken = request.cookies.get('auth_token')?.value
  const token = bearerToken || cookieToken

  const jwtPayload = token ? await verifyAndDecodeJwt(token) : null
  const isAuthenticated = !!jwtPayload
  const userType = jwtPayload?.userType

  // ── Set SameSite=Strict cookie policy via response headers ──────
  const response = NextResponse.next()
  // SameSite 쿠키 정책은 Set-Cookie 헤더에 포함되므로
  // 기존 쿠키에 대해서는 API 응답 시 적용 (여기서는 CSRF 방어 헌더만 추가)
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('x-request-id', requestId)
  response.headers.set('x-trace-id', traceId)
  response.headers.set('Cache-Control', 'no-store')

  // ── fly.dev 는 색인만 막는다 (리다이렉트하지 않는다) ──────────────
  // 플랫폼 헬스체크와 내부 호출이 이 호스트로 오고, 여기서 3xx를 내면
  // 헬스체크 판정이 흔들린다. 주소는 살려 두고 로봇에게만 "보지 마라"고 한다.
  if (hostname.endsWith('.fly.dev')) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  }

  // Public routes — always allow
  if (
    pathname.startsWith('/reference/survey') ||
    pathname.startsWith('/terms') ||
    pathname.startsWith('/privacy') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/listings') ||
    pathname.startsWith('/properties') // 공개 매물 검색
  ) {
    return response
  }

  // ── 인증 필요 경로 ──────────────────────────────────────────────
  const protectedPrefixes = ['/profile', '/onboarding', '/landlord', '/admin', '/verify-phone']
  const isProtected = protectedPrefixes.some((p) => pathname.startsWith(p))

  if (isProtected && !isAuthenticated) {
    // clone()을 쓰면 원래 페이지의 쿼리스트링이 `/login`에 그대로 얹혀서
    // `?tab=x&redirect=/landlord` 같은 주소가 된다. 로그인 화면이 읽는 파라미터와
    // 섞이므로 주소를 새로 만들고, 원래 쿼리는 redirect 값 안에 담아 보낸다.
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('redirect', pathname + search)
    const response = NextResponse.redirect(loginUrl)
    response.headers.set('x-request-id', requestId)
    response.headers.set('x-trace-id', traceId)
    return response
  }

  // ── 권한 기반 라우팅 ────────────────────────────────────────────
  // /admin/* → admin 전용
  if (pathname.startsWith('/admin') && userType !== 'admin') {
    const response = NextResponse.redirect(new URL('/', request.url))
    response.headers.set('x-request-id', requestId)
    response.headers.set('x-trace-id', traceId)
    return response
  }

  // /landlord/* → landlord 또는 admin만
  if (
    pathname.startsWith('/landlord') &&
    userType !== 'landlord' &&
    userType !== 'admin'
  ) {
    const response = NextResponse.redirect(new URL('/profile', request.url))
    response.headers.set('x-request-id', requestId)
    response.headers.set('x-trace-id', traceId)
    return response
  }

  // /onboarding/* → tenant만 (landlord는 /landlord/onboarding)
  if (pathname.startsWith('/onboarding') && userType === 'landlord') {
    const response = NextResponse.redirect(new URL('/landlord/onboarding', request.url))
    response.headers.set('x-request-id', requestId)
    response.headers.set('x-trace-id', traceId)
    return response
  }

  // ── 이미 로그인한 경우 auth 페이지 접근 시 리다이렉트 ────────────
  const authPages = ['/login', '/signup']
  const isAuthPage = authPages.some((p) => pathname === p || pathname.startsWith(p + '/'))

  if (isAuthPage && isAuthenticated) {
    // user_type에 맞는 홈으로 리다이렉트
    const destination =
      contractTalkReturnPath(request.nextUrl.searchParams.get('redirect')) ??
      (userType === 'landlord' ? '/landlord' : userType === 'admin' ? '/admin' : '/profile')
    const response = NextResponse.redirect(new URL(destination, request.url))
    response.headers.set('x-request-id', requestId)
    response.headers.set('x-trace-id', traceId)
    return response
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|demo/public-mock|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
