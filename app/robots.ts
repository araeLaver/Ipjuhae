import type { MetadataRoute } from 'next'

/**
 * robots.txt는 이 파일 하나에서만 만든다.
 *
 * `public/robots.txt`가 함께 있으면 정적 파일이 우선해서 이 라우트가 쓰이지 않는다.
 * 실제로 그 상태였고, 정적 파일에는 없는 주소(`/match` — 실제 경로는 `/matches`)가
 * 허용 목록에 남아 있었다. 두 곳에 같은 규칙을 두면 언젠가 한쪽만 고쳐지므로
 * 정적 파일을 지우고 여기로 모았다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          // 개인화·권한 화면
          '/admin/',
          '/api/',
          '/dashboard',
          '/onboarding/',
          '/landlord/',
          '/messages/',
          '/settings/',
          '/profile/edit',
          '/profile/verification',
          '/profile/reference',
          // 색인 대상이 아닌 폼 화면 (각 폴더 layout.tsx 의 noindex 와 같은 목록)
          '/listings/new',
          '/tenant/',
        ],
      },
    ],
    sitemap: 'https://www.ipjuhae.com/sitemap.xml',
  }
}
