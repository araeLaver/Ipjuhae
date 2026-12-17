import type { Metadata } from 'next'

/**
 * 매물 등록 폼(`/listings/new`) — 색인 대상이 아니다.
 *
 * 목록 화면은 `/properties`로 통합됐지만 등록 폼은 이 주소에 남아 있다.
 * 빈 입력 폼이 검색에 걸리면 유입이 아니라 이탈이 된다.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  alternates: { canonical: '/listings/new' },
}

export default function ListingsNewLayout({ children }: { children: React.ReactNode }) {
  return children
}
