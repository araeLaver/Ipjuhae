import type { Metadata } from 'next'
import Link from 'next/link'
import { Header } from '@/components/layout/header'
import { ApexBackupNotice } from '@/components/apex-backup-notice'
import { DepositRiskCheck } from '@/components/deposit-risk-check'
import { CHECK_TOOL_JSONLD } from '@/lib/seo-jsonld'

/**
 * SNS에서 들어오는 사람이 처음 닿는 곳.
 *
 * 글만 있는 페이지는 읽고 나간다. 직접 숫자를 넣어보고 답을 받으면 한 번 더 온다.
 * 커뮤니티로 가는 길을 위아래에 둔다.
 */
export const metadata: Metadata = {
  // 루트 레이아웃이 "| 입주해"를 붙이므로 여기서는 붙이지 않는다.
  title: '보증금 돌려받을 수 있는 집인가',
  description:
    '등기부와 시세 숫자로 보증금 부담을 점검하고 집 후보를 비교하세요. 계약 전 확인 기록을 내려받고 이어볼 수 있습니다.',
  openGraph: {
    title: '보증금, 돌려받을 수 있는 집인가',
    description: '등기부와 시세 숫자를 넣으면 계약 전에 확인할 것을 알려드립니다.',
    url: 'https://www.ipjuhae.com/check',
    siteName: '입주해',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: { canonical: 'https://www.ipjuhae.com/check' },
}

export default function CheckPage() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="px-4 py-10 sm:py-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(CHECK_TOOL_JSONLD) }}
        />
        <div className="mx-auto mb-4 flex max-w-xl flex-wrap items-center gap-4 text-sm">
          <a href="#candidates" className="font-semibold text-primary underline">저장한 후보 집 보기</a>
          <Link href="/tools/hug-check" className="text-muted-foreground underline underline-offset-4 hover:text-primary">HUG 126% 보증보험 계산기</Link>
          <Link href="/tools/special-terms" className="text-muted-foreground underline underline-offset-4 hover:text-primary">전세 필수 특약 생성기</Link>
          <Link href="/tools/contract-day" className="text-muted-foreground underline underline-offset-4 hover:text-primary">계약 당일 체크시트</Link>
          <Link href="/tools/rent-convert" className="text-muted-foreground underline underline-offset-4 hover:text-primary">전월세 전환율 계산기</Link>
          <Link href="/demo/trust-card" className="text-muted-foreground underline underline-offset-4 hover:text-primary">특허 Trust Card 체험</Link>
        </div>
        <ApexBackupNotice />
        <DepositRiskCheck />

        <div className="mx-auto mt-10 w-full max-w-xl border-t pt-6">
          <p className="text-sm text-muted-foreground">
            계약 전에 확인할 것을 순서대로 정리해 두었습니다. 등기부 읽는 법 12편, 임대인이 확인할 것
            6편.
          </p>
          <Link
            href="/community"
            className="mt-3 inline-block text-sm font-semibold text-primary underline underline-offset-4"
          >
            입주해 커뮤니티로 가기
          </Link>
        </div>
      </main>
    </div>
  )
}
