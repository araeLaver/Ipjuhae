'use client'

/**
 * 설치 안내.
 *
 * 기기를 보고 필요한 것만 보여준다. 안드로이드는 Google Play 정식 링크로,
 * 아이폰은 App Store 심사 완료 전까지 Safari 홈 화면 추가로 안내한다.
 */

import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/card'
import { APP_STORE_URL, isAppStoreLive, PLAY_STORE_URL } from '@/components/tester-banner'

type Platform = 'android' | 'ios' | 'desktop' | 'unknown'

function detect(): Platform {
  if (typeof navigator === 'undefined') return 'unknown'
  const ua = navigator.userAgent
  if (/android/i.test(ua)) return 'android'
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
    return 'ios'
  }
  return 'desktop'
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 text-sm leading-relaxed">
      <span className="shrink-0 font-bold text-primary">{n}</span>
      <span>{children}</span>
    </li>
  )
}

function AndroidGuide() {
  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <div className="space-y-1.5">
        <h2 className="text-base font-bold">안드로이드 (Google Play 정식 출시)</h2>
        <p className="text-sm text-muted-foreground">
          Google Play 스토어에서 입주해 공식 앱을 바로 무료로 설치하실 수 있습니다.
        </p>
      </div>
      <a
        href={PLAY_STORE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
      >
        Google Play에서 무료 다운로드
      </a>
      <p className="text-xs text-muted-foreground">
        설치 없이 웹에서 바로 쓰고 싶다면{' '}
        <a href="/check?from=install" className="font-semibold text-primary underline underline-offset-4">
          보증금 점검 화면
        </a>
        을 Chrome 홈 화면에 추가해 이용하실 수도 있습니다.
      </p>
    </Card>
  )
}

function IosGuide({ appStoreLive }: { appStoreLive: boolean }) {
  if (appStoreLive) {
    return (
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="space-y-1.5">
          <h2 className="text-base font-bold">아이폰 (App Store 정식 출시)</h2>
          <p className="text-sm text-muted-foreground">
            App Store에서 입주해 공식 iOS 앱을 바로 무료로 설치하실 수 있습니다.
          </p>
        </div>
        <a
          href={APP_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-full items-center justify-center rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
        >
          App Store에서 무료 다운로드
        </a>
        <p className="text-xs text-muted-foreground">
          설치 없이 웹에서 바로 쓰고 싶다면{' '}
          <a href="/check?from=install" className="font-semibold text-primary underline underline-offset-4">
            보증금 점검 화면
          </a>
          을 Safari에서 바로 이용하실 수도 있습니다.
        </p>
      </Card>
    )
  }

  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <div className="space-y-1.5">
        <h2 className="text-base font-bold">아이폰 (iOS)</h2>
        <p className="text-xs text-muted-foreground">
          App Store 심사 진행 중 · 지금 바로 홈 화면에 추가해 앱처럼 쓰실 수 있습니다
        </p>
      </div>

      <ol className="space-y-2.5">
        <Step n={1}>
          사파리로 <strong className="font-semibold">www.ipjuhae.com/check</strong> 를 엽니다
        </Step>
        <Step n={2}>아래쪽 가운데 공유 버튼을 누릅니다</Step>
        <Step n={3}>
          목록을 내려서 <strong className="font-semibold">홈 화면에 추가</strong> 를 누릅니다
        </Step>
        <Step n={4}>홈 화면에 생긴 아이콘으로 여시면 됩니다</Step>
      </ol>

      <p className="text-xs leading-relaxed text-muted-foreground">
        크롬이 아니라 사파리로 여셔야 홈 화면에 추가가 나옵니다. iOS 정식 앱은 App Store
        심사가 완료되는 대로 바로 연결됩니다.
      </p>
    </Card>
  )
}

function DesktopGuide({ appStoreLive }: { appStoreLive: boolean }) {
  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <div className="space-y-1.5">
        <h2 className="text-base font-bold">지금 보시는 기기 (PC)</h2>
        <p className="text-xs text-muted-foreground">
          {appStoreLive
            ? '안드로이드와 아이폰 모두 스토어에서 바로 설치할 수 있고, PC에서는 설치 없이 웹으로 바로 이용할 수 있습니다.'
            : '안드로이드는 Google Play에서 바로 설치할 수 있고, PC에서는 설치 없이 웹으로 바로 이용할 수 있습니다.'}
        </p>
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row">
        <a
          href={PLAY_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
        >
          Google Play 스토어 보기
        </a>
        {appStoreLive ? (
          <a
            href={APP_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-lg bg-foreground px-4 py-3 text-sm font-bold text-background transition-opacity hover:opacity-90"
          >
            App Store 보기
          </a>
        ) : null}
        <a
          href="/check?from=install"
          className="inline-flex items-center justify-center rounded-lg border bg-background px-4 py-3 text-sm font-semibold transition-colors hover:bg-muted/50"
        >
          PC 웹에서 바로 쓰기
        </a>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        아이폰에서는 Safari로 <strong className="font-semibold">www.ipjuhae.com/install</strong>을
        여시면 {appStoreLive ? 'App Store 링크를 바로 확인하실 수 있습니다.' : '홈 화면 추가 방법을 바로 보실 수 있습니다.'}
      </p>
    </Card>
  )
}

export function InstallGuide({
  appStoreLive = isAppStoreLive(),
}: {
  appStoreLive?: boolean
} = {}) {
  const [platform, setPlatform] = useState<Platform>('unknown')

  useEffect(() => {
    setPlatform(detect())
  }, [])

  if (platform === 'unknown') {
    return (
      <Card className="p-5 sm:p-6">
        <p className="text-sm text-muted-foreground">기기를 확인하는 중입니다</p>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {platform === 'android' ? <AndroidGuide /> : null}
      {platform === 'ios' ? <IosGuide appStoreLive={appStoreLive} /> : null}
      {platform === 'desktop' ? <DesktopGuide appStoreLive={appStoreLive} /> : null}
    </div>
  )
}
