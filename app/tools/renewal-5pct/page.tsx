import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { Renewal5PctCalculator } from '@/components/tools/renewal-5pct-calculator'
import { RENEWAL_5PCT_JSONLD } from '@/lib/renewal-5pct'

export const metadata: Metadata = {
  title: '임대차 재계약 5% 상한 · 계약갱신청구권 계산기',
  description:
    '전세·월세·반전세 재계약 시 5% 증액 상한 초과 여부와 계약갱신청구권 통보 가능 기간을 무료 계산하고, 집주인에게 보낼 통보·조정 카톡 초안을 바로 복사하세요.',
  openGraph: {
    title: '임대차 재계약 5% 상한 · 계약갱신청구권 계산기 | 입주해',
    description:
      '집주인이 5% 이상 인상을 요구할 때 법정 최대 보증금·월세와 정중한 통보 문자 초안을 3초 만에 계산하세요.',
    url: 'https://www.ipjuhae.com/tools/renewal-5pct',
    siteName: '입주해',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: { canonical: '/tools/renewal-5pct' },
}

export default function Renewal5PctPage() {
  return (
    <div className="min-h-screen bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(RENEWAL_5PCT_JSONLD) }}
      />
      <Header />
      <main className="px-4 py-10 sm:py-14">
        <Renewal5PctCalculator />
      </main>
    </div>
  )
}
