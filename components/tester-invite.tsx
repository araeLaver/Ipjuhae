'use client'

/**
 * `/check` 결과 화면 하단의 앱 설치 안내.
 *
 * 계산 결과를 본 직후에만 보여준다. Google Play 정식 출시가 완료되어
 * Android 사용자는 스토어에서 바로 설치하고, iOS 사용자는 Safari 홈 화면 추가로
 * 바로 쓸 수 있도록 안내한다.
 */

import { useEffect } from 'react'
import Link from 'next/link'
import { track } from '@/lib/analytics-client'
import { getAttribution } from '@/lib/attribution'
import { PLAY_STORE_URL } from '@/components/tester-banner'

export function TesterInvite() {
  useEffect(() => {
    track('tester_invite_shown', {
      properties: { surface: 'web', ...getAttribution() },
    })
  }, [])

  function onInstallClick() {
    track('install_guide_clicked', {
      properties: { surface: 'web', ...getAttribution() },
    })
  }

  return (
    <aside className="rounded-xl border border-primary/25 bg-primary/5 p-5">
      <h2 className="text-balance text-base font-bold leading-snug">
        폰에 두고 쓰실 수 있습니다
      </h2>

      <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
        계약은 한 번에 끝나지 않습니다. 집을 몇 군데 보실 거라면 앱으로 설치해 두고
        매물마다 바로 점검해 보세요.
      </p>

      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
        <a
          href={PLAY_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onInstallClick}
          className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
        >
          Google Play에서 무료 다운로드
        </a>
        <Link
          href="/install?from=check_result"
          onClick={onInstallClick}
          className="inline-flex items-center justify-center rounded-lg border bg-background px-4 py-3 text-sm font-semibold transition-colors hover:bg-muted/50"
        >
          아이폰 홈 화면 추가 안내
        </Link>
      </div>

      <p className="mt-3.5 text-xs leading-relaxed text-muted-foreground">
        안드로이드는 Google Play에서 바로 설치할 수 있으며, 아이폰 앱은 App Store 심사
        중입니다.
      </p>
    </aside>
  )
}
