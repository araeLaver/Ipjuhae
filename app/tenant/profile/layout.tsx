import type { Metadata } from 'next'

/**
 * 세입자 프로필 입력 화면 — 색인 대상이 아니다.
 *
 * 로그인한 본인만 채우는 화면이라 검색 결과에 노출될 이유가 없고, 노출되면
 * 빈 폼만 보고 들어온 사람에게 "서비스가 비어 있다"는 인상을 준다.
 * 색인만 막고 링크 따라가기는 허용한다.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: true },
  alternates: { canonical: '/tenant/profile' },
}

export default function TenantProfileLayout({ children }: { children: React.ReactNode }) {
  return children
}
