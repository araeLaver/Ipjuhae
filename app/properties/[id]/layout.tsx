import type { Metadata } from 'next'

/**
 * 매물 상세의 canonical.
 *
 * 페이지가 `'use client'`라 metadata를 내보낼 수 없고, canonical은 id마다 달라야
 * 하므로 레이아웃의 `generateMetadata`에서 만든다. 레이아웃도 세그먼트 `params`를
 * 받으므로 여기서 id를 읽을 수 있다(Next 15부터 `params`는 Promise).
 *
 * id를 그대로 붙이지 않고 `encodeURIComponent`를 거치는 이유: canonical은 실제
 * 요청 URL과 글자 단위로 같아야 검색엔진이 같은 문서로 본다. 인코딩하지 않으면
 * `%2F` 같은 문자가 든 id에서 canonical과 실제 주소가 갈린다.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  return {
    alternates: { canonical: `/properties/${encodeURIComponent(id)}` },
  }
}

export default function PropertyDetailLayout({ children }: { children: React.ReactNode }) {
  return children
}
