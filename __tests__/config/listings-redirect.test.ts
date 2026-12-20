/**
 * `/listings` → `/properties` 영구 리다이렉트 회귀 테스트.
 *
 * 설정이 사라지거나 임시 이동으로 바뀌는 것, 등록 폼까지 삼키는 것을 막는다.
 * 실제 서버의 308 응답은 Next가 설정을 해석한 결과라 여기서 증명하지 않는다.
 */
import { describe, expect, it } from 'vitest'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextConfig = require('../../next.config.js') as {
  redirects: () => Promise<Array<{ source: string; destination: string; permanent: boolean }>>
}

describe('/listings 정리', () => {
  it('목록 주소만 `/properties`로 영구 리다이렉트한다', async () => {
    const redirects = await nextConfig.redirects()

    // `/listings/:path*` 같은 규칙이 생기면 `/listings/new`(등록 폼)가 막힌다.
    expect(redirects.filter((rule) => rule.source.startsWith('/listings'))).toEqual([
      { source: '/listings', destination: '/properties', permanent: true },
    ])
  })
})
