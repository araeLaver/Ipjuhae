import type { Metadata } from 'next'

/**
 * 신뢰센터(데이터 점수) 소개 화면의 canonical. 페이지가 `'use client'`라 레이아웃에서 붙인다.
 */
export const metadata: Metadata = {
  alternates: { canonical: '/trust-center' },
}

export default function TrustCenterLayout({ children }: { children: React.ReactNode }) {
  return children
}
