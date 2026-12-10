import type { Metadata } from 'next'

/**
 * 매물 찾기 목록의 canonical.
 *
 * 이 페이지는 `'use client'`라 metadata를 직접 내보낼 수 없어서 레이아웃에서 붙인다.
 * canonical이 없으면 같은 화면이 세 주소(`www.ipjuhae.com`, `ipjuhae.com`,
 * `ipjuhae-production.fly.dev`)에서 서로 다른 문서로 색인된다. Search Console이
 * "중복, 사용자가 선택한 표준이 없는 페이지"로 보고하던 것의 한 갈래가 이 경우다.
 *
 * 상대 경로로 두면 `app/layout.tsx`의 `metadataBase`(= `NEXT_PUBLIC_APP_URL`,
 * 운영은 `https://www.ipjuhae.com`)와 합쳐져 절대 URL이 된다. 도메인을 여기서
 * 다시 적지 않는 이유는 한 곳에서만 정하기 위해서다.
 */
export const metadata: Metadata = {
  alternates: { canonical: '/properties' },
}

export default function PropertiesLayout({ children }: { children: React.ReactNode }) {
  return children
}
