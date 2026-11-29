import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { PatentTrustCardDemo } from '@/components/demo/patent-trust-card-demo'

export const metadata: Metadata = {
  title: '특허 Trust Card 10초 체험 — 최소공개 검증카드 · 즉시 회수 시뮬레이터',
  description:
    '로그인 없이 10초 만에 입주해 특허 신뢰엔진(DATA SCORE · 최소공개 Trust Card · 회수 장벽 · 권리변동 시 계약 자동 롤백)을 직접 체험해 보세요.',
  alternates: { canonical: 'https://www.ipjuhae.com/demo/trust-card' },
}

export default function DemoTrustCardPage() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="px-4 py-10 sm:py-14">
        <PatentTrustCardDemo />
      </main>
    </div>
  )
}
