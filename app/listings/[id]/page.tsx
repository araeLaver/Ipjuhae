import { permanentRedirect } from 'next/navigation'

// Unified into `properties`; forward legacy listing detail URLs to the property.
// 308인 이유와 soft redirect(200 + NEXT_REDIRECT template)를 만든 `loading.tsx`
// 제거 이유는 `app/listings/page.tsx` 주석 참고.
export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  permanentRedirect(`/properties/${encodeURIComponent(id)}`)
}
