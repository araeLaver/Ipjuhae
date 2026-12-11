import type { Metadata } from 'next'

/**
 * 매칭 목록의 canonical. 페이지가 `'use client'`라 레이아웃에서 붙인다.
 * `?region=`·`?sort=` 같은 필터 쿼리는 canonical에 넣지 않는다 — 같은 내용이
 * 쿼리 수만큼 중복 문서가 되는 것을 막는 것이 이 태그의 목적이다.
 */
export const metadata: Metadata = {
  alternates: { canonical: '/matches' },
}

export default function MatchesLayout({ children }: { children: React.ReactNode }) {
  return children
}
