import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageContainer } from '@/components/layout/page-container'
import { BrokerProfileSettings } from '@/components/settings/broker-profile-settings'
import { brokerProfilesEnabled } from '@/lib/broker-profiles'

// 플래그를 요청마다 읽는다(빌드 시점 값으로 굳지 않게).
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: '중개사 공개 프로필 설정',
  robots: { index: false, follow: false },
}

export default function BrokerProfileSettingsPage() {
  if (!brokerProfilesEnabled()) notFound()
  return (
    <PageContainer maxWidth="sm">
      <BrokerProfileSettings />
    </PageContainer>
  )
}
