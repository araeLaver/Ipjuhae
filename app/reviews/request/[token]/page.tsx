import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { PageContainer } from '@/components/layout/page-container'
import { ReviewRequestForm } from '@/components/reviews/review-request-form'
import { getCurrentUser } from '@/lib/auth'
import { loadReviewRequest, reviewRequestsEnabled, TOKEN_PATTERN } from '@/lib/review-requests'

// 플래그·로그인·토큰을 요청마다 확인한다.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '거래 평가 남기기',
  robots: { index: false, follow: false },
  // 주소창의 토큰이 다른 사이트로 새지 않게 한다.
  referrer: 'no-referrer',
}

export default async function ReviewRequestPage({ params }: { params: Promise<{ token: string }> }) {
  if (!reviewRequestsEnabled()) notFound()
  const { token } = await params
  if (!TOKEN_PATTERN.test(token)) notFound()

  const user = await getCurrentUser()
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/reviews/request/${token}`)}`)

  const result = await loadReviewRequest(token, user.id)
  // 다른 사람의 토큰이면 있는지 없는지도 알리지 않는다.
  if (result.status !== 'ok') notFound()

  return (
    <PageContainer maxWidth="sm">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">거래 평가 남기기</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            입주해에 기록된 계약이 마무리됐어요. 함께한 분들에 대한 별점을 남겨 주세요. 원하는 대상만 평가해도 돼요.
          </p>
        </div>
        <ReviewRequestForm token={token} targets={result.request.targets} />
        <p className="text-xs text-muted-foreground">
          한줄평은 공개되지 않아요. 담당 공인중개사에게 남긴 별점은, 같은 중개사에 대한 평가가 3건 이상 모이면 중개사 공개 프로필의 평균 별점에 반영될 수 있어요.
          남긴 평가는 이 화면에서 언제든 고칠 수 있어요.
        </p>
      </div>
    </PageContainer>
  )
}
