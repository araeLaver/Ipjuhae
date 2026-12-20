import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'
import { ApexBackupNotice } from '@/components/apex-backup-notice'
import { ContractDayChecklist } from '@/components/tools/contract-day-checklist'
import { CONTRACT_DAY_JSONLD } from '@/lib/seo-jsonld'

export const metadata: Metadata = {
  title: '전월세 계약 당일 체크시트 · 잔금일 대항력 타임라인',
  description:
    '전세·월세 계약금 송금 직전, 계약서 특약 날인, 잔금일 전입신고·확정일자, 입주 익일 대항력 발생까지 현장에서 하나씩 체크하는 무료 체크리스트입니다.',
  openGraph: {
    title: '전월세 계약 당일 체크시트 & 잔금일 대항력 타임라인 | 입주해',
    description: '계약금 입금 전부터 잔금일 전입신고·확정일자까지 현장에서 바로 체크하세요.',
    url: 'https://www.ipjuhae.com/tools/contract-day',
    siteName: '입주해',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: { canonical: 'https://www.ipjuhae.com/tools/contract-day' },
}

export default function ContractDayPage() {
  return (
    <div className="min-h-screen bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(CONTRACT_DAY_JSONLD) }}
      />
      <Header />
      <main className="px-4 py-10 sm:py-14">
        <ApexBackupNotice />
        <ContractDayChecklist />
      </main>
    </div>
  )
}
