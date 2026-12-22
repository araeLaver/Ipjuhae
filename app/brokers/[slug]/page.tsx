import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Header } from '@/components/layout/header'
import { Card, CardContent } from '@/components/ui/card'
import {
  brokerProfilesEnabled,
  getPublicBrokerProfile,
  MIN_PUBLIC_COUNT,
  type CountSummary,
  type ReviewSummary,
} from '@/lib/broker-profiles'

// 플래그와 공개 여부를 요청마다 확인한다. 정적으로 굳으면 비공개로 바꿔도 페이지가 남는다.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '공인중개사 공개 프로필',
  // 출시 전: 검색엔진에 올리지 않는다.
  robots: { index: false, follow: false },
}

const FEW_RECORDS = '아직 확인된 기록이 적습니다'

function TransactionsFact({ summary }: { summary: CountSummary }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">확인된 거래</dt>
      <dd className="mt-1 text-lg font-semibold">{summary.shown ? `${summary.count}건` : FEW_RECORDS}</dd>
    </div>
  )
}

function ReviewsFact({ summary }: { summary: ReviewSummary }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">거래 당사자 평가</dt>
      <dd className="mt-1 text-lg font-semibold">
        {summary.shown ? `평균 별점 ${summary.average.toFixed(1)} · ${summary.count}건` : FEW_RECORDS}
      </dd>
    </div>
  )
}

export default async function BrokerPublicProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  if (!brokerProfilesEnabled()) notFound()
  const { slug } = await params
  const profile = await getPublicBrokerProfile(slug)
  if (!profile) notFound()

  return (
    <div className="min-h-screen bg-muted/50 dark:bg-background flex flex-col">
      <Header />
      <main className="flex-1 w-full max-w-xl mx-auto p-6 space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">공인중개사</p>
          <h1 className="text-2xl font-bold">{profile.displayName}</h1>
          {profile.officeName && <p className="mt-1 text-muted-foreground">{profile.officeName}</p>}
          <p className="mt-2 text-sm text-muted-foreground">
            {profile.joinedYear}년 {profile.joinedMonth}월 가입
          </p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <dl className="grid gap-5 sm:grid-cols-2">
              <TransactionsFact summary={profile.transactions} />
              <ReviewsFact summary={profile.reviews} />
            </dl>
          </CardContent>
        </Card>

        <section className="text-sm text-muted-foreground space-y-2">
          <h2 className="font-semibold text-foreground">이 기록은 이렇게 셉니다</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>확인된 거래: 이 중개사가 맡은 거래 중 임대인이나 임차인이 직접 계약 완료 또는 갱신을 기록한 건입니다. 중개사 본인이 기록한 건은 세지 않습니다.</li>
            <li>평가: 그 거래의 임대인·임차인이 남긴 별점만 셉니다. 한줄평은 공개하지 않습니다.</li>
            <li>
              개별 거래나 평가한 사람을 짐작할 수 없도록 {MIN_PUBLIC_COUNT}건 이상일 때만 숫자를 보여드립니다.
            </li>
            <li>입주해 밖에서 이뤄진 거래는 포함되지 않습니다. 점수나 등급을 매기지 않습니다.</li>
          </ul>
        </section>
      </main>
    </div>
  )
}
