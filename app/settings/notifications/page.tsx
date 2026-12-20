import type { Metadata } from 'next'
import { PageContainer } from '@/components/layout/page-container'
import { NotificationSettings } from '@/components/settings/notification-settings'

export const metadata: Metadata = {
  title: '알림 설정',
  robots: { index: false, follow: false },
}

export default function NotificationSettingsPage() {
  return (
    <PageContainer maxWidth="sm">
      <NotificationSettings />
    </PageContainer>
  )
}
