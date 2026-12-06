import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { MoveOutCalculator } from '@/components/tools/move-out-calculator'
import { MOVE_OUT_JSONLD } from '@/lib/move-out'

export const metadata: Metadata = {
  title: '퇴실 원상복구 분쟁 판정기 · 수리비 감가상각 계산기',
  description:
    '벽지 변색·장판 눌림·결로 곰팡이·퇴실 청소비·장기수선충당금 등 15대 퇴실 분쟁 항목의 임대인/임차인 부담 기준과 감가상각 분담액을 무료 판정하고 대응 카톡 초안을 복사하세요.',
  openGraph: {
    title: '퇴실 원상복구 분쟁 판정기 · 부당 수리비 대응 카톡 | 입주해',
    description:
      '이사 나갈 때 벽지·장판·청소비 공제, 통상손모(자연 노후)와 감가상각 기준을 10초 만에 확인하세요.',
    url: 'https://www.ipjuhae.com/tools/move-out',
    siteName: '입주해',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: { canonical: '/tools/move-out' },
}

export default function MoveOutPage() {
  return (
    <div className="min-h-screen bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(MOVE_OUT_JSONLD) }}
      />
      <Header />
      <main className="px-4 py-10 sm:py-14">
        <MoveOutCalculator />
      </main>
    </div>
  )
}
