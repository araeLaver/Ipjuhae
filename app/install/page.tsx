import type { Metadata } from 'next'
import Link from 'next/link'
import { InstallGuide } from '@/components/install-guide'
import { APP_STORE_URL, isAppStoreLive, PLAY_STORE_URL } from '@/components/tester-banner'

/**
 * 앱 설치 안내.
 *
 * 안드로이드는 Google Play 정식 출시 링크를 제공하고,
 * 아이폰은 App Store 심사 완료 전까지 Safari 홈 화면 추가를 안내한다.
 */
export const metadata: Metadata = {
  title: '앱으로 쓰기',
  description:
    '입주해 Android 앱은 Google Play에서 무료로 설치할 수 있습니다. 아이폰과 PC에서는 웹 및 홈 화면 추가로 바로 이용하세요.',
  openGraph: {
    title: '입주해 앱으로 쓰기',
    description: 'Google Play에서 설치하거나 홈 화면에 두고 계약 전에 바로 확인하세요.',
    url: 'https://www.ipjuhae.com/install',
    siteName: '입주해',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: { canonical: 'https://www.ipjuhae.com/install' },
}

export default function AppPage() {
  const appStoreLive = isAppStoreLive()
  return (
    <main className="min-h-screen bg-background px-4 py-10 sm:py-14">
      <div className="mx-auto w-full max-w-xl space-y-8">
        <header className="space-y-3">
          <h1 className="text-balance text-2xl font-bold leading-snug sm:text-3xl">
            폰에 설치해서 쓰기
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            설치하지 않고{' '}
            <Link href="/check" className="text-primary underline underline-offset-4">
              웹에서 바로
            </Link>{' '}
            쓰셔도 됩니다. 자주 보실 거면 앱이나 홈 화면에 두는 편이 편합니다.
          </p>
        </header>

        <InstallGuide />

        <section className="space-y-3 border-t pt-6">
          <h2 className="text-sm font-bold">스토어 출시 현황</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            안드로이드 공식 앱은{' '}
            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline underline-offset-4"
            >
              Google Play 스토어
            </a>
            에 정식 출시되었습니다.{' '}
            {appStoreLive ? (
              <>
                아이폰(iOS) 공식 앱도{' '}
                <a
                  href={APP_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary underline underline-offset-4"
                >
                  Apple App Store
                </a>
                에서 바로 무료로 내려받으실 수 있습니다.
              </>
            ) : (
              '아이폰(iOS) 앱은 현재 Apple App Store 심사가 진행 중이며, 승인 즉시 이 페이지와 홈 화면에 App Store 다운로드 링크를 연결해 드립니다.'
            )}
          </p>
        </section>
      </div>
    </main>
  )
}
