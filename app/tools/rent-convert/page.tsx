import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { RentConvertCalculator } from '@/components/tools/rent-convert-calculator'
import { RENT_CONVERT_JSONLD } from '@/lib/seo-jsonld'

export const metadata: Metadata = {
  title: '전월세 전환율 계산기 · 반전세 적정 월세 · 전세 환산',
  description:
    '전세를 반전세·월세로 바꿀 때 적정 월세와 월세→전세 환산 보증금을 법정 상한 전환율과 전세대출 금리 기준으로 무료 계산하고 협상 카톡 초안까지 복사하세요.',
  openGraph: {
    title: '전월세 전환율 · 반전세 적정 월세 계산기 | 입주해',
    description:
      '보증금 1억당 적정 월세, 전세대출 금리 유불리 비교, 중개사 반전세 협상 문자까지 3초 만에 계산하세요.',
    url: 'https://www.ipjuhae.com/tools/rent-convert',
    siteName: '입주해',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: { canonical: 'https://www.ipjuhae.com/tools/rent-convert' },
}

export default function RentConvertPage() {
  return (
    <div className="min-h-screen bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(RENT_CONVERT_JSONLD) }}
      />
      <Header />
      <main className="px-4 py-10 sm:py-14">
        <RentConvertCalculator />
      </main>
    </div>
  )
}
