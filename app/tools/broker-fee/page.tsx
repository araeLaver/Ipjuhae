import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { BrokerFeeCalculator } from '@/components/tools/broker-fee-calculator'
import { BROKER_FEE_JSONLD } from '@/lib/broker-fee'

export const metadata: Metadata = {
  title: '부동산 복비(중개보수) 상한 · 월세 연말정산 환급 계산기',
  description:
    '전세·월세·매매·주거용 오피스텔 법정 중개보수 상한(5천만 미만 ×70 경감·부가세 포함)과 월세 연말정산 세액공제 환급액을 가입 없이 3초 만에 계산하세요.',
  openGraph: {
    title: '부동산 복비(중개보수) 상한 · 월세 세액공제 계산기 | 입주해',
    description:
      '중개사가 요구한 복비가 법정 상한을 넘는지 3초 만에 확인하고 월세 연말정산 환급액까지 계산하세요.',
    url: 'https://www.ipjuhae.com/tools/broker-fee',
    siteName: '입주해',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: { canonical: '/tools/broker-fee' },
}

export default function BrokerFeePage() {
  return (
    <div className="min-h-screen bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(BROKER_FEE_JSONLD) }}
      />
      <Header />
      <main className="px-4 py-10 sm:py-14">
        <BrokerFeeCalculator />
      </main>
    </div>
  )
}
