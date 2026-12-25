'use client'

/**
 * 첫 화면의 앱·테스터 칸.
 *
 * `/check` 결과 아래에 붙는 TesterInvite와 역할이 다르다. 저쪽은 계산을 해본
 * 사람에게 권하는 것이고, 이쪽은 처음 온 사람에게 "앱도 있다"를 알리는 자리다.
 * 그래서 문장이 짧고, 테스터 부탁은 뒤에 둔다.
 *
 * Google Play 프로덕션 승인 후 `NEXT_PUBLIC_PLAY_STORE_LIVE=true`로 전환하면
 * 테스터 모집 안내가 정식 Google Play 다운로드 배너로 자동 교체된다.
 */

import { useEffect } from 'react'
import Link from 'next/link'
import { track } from '@/lib/analytics-client'
import { getAttribution } from '@/lib/attribution'

export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.ipjuhae.app'

export const APP_STORE_URL = 'https://apps.apple.com/kr/app/id6846058361'

export function isPlayStoreLive(
  envValue: string | undefined = process.env.NEXT_PUBLIC_PLAY_STORE_LIVE,
): boolean {
  return envValue !== 'false'
}

export function isAppStoreLive(
  envValue: string | undefined = process.env.NEXT_PUBLIC_APP_STORE_LIVE,
): boolean {
  return envValue === 'true'
}

export function TesterBanner({
  playStoreLive = isPlayStoreLive(),
  appStoreLive = isAppStoreLive(),
  variant = 'full',
}: {
  playStoreLive?: boolean
  appStoreLive?: boolean
  /** compact: 홈 맨 위 한 줄 띠. 큰 박스가 첫 화면을 차지하지 않게 한다. */
  variant?: 'full' | 'compact'
} = {}) {
  useEffect(() => {
    track('tester_invite_shown', {
      properties: { surface: 'home', ...getAttribution() },
    })
  }, [])

  if (variant === 'compact') {
    return (
      <aside
        aria-label={playStoreLive ? '입주해 Android 앱 안내' : '안드로이드 테스터 모집'}
        className="border-b bg-background"
      >
        <p className="mx-auto max-w-xl px-5 py-2.5 text-sm text-muted-foreground">
          {playStoreLive ? (
            <>
              {appStoreLive ? 'Android · iOS 앱 출시.' : 'Android 앱 출시.'}{' '}
              <a
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  track('install_guide_clicked', {
                    properties: { surface: 'home', ...getAttribution() },
                  })
                }
                className="font-semibold text-foreground underline underline-offset-4"
              >
                Google Play 설치
              </a>
              <span aria-hidden="true"> · </span>
              {appStoreLive ? (
                <a
                  href={APP_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    track('install_guide_clicked', {
                      properties: { surface: 'home', ...getAttribution() },
                    })
                  }
                  className="font-semibold text-foreground underline underline-offset-4"
                >
                  App Store 설치
                </a>
              ) : (
                <Link
                  href="/install?from=home_banner"
                  onClick={() =>
                    track('install_guide_clicked', {
                      properties: { surface: 'home', ...getAttribution() },
                    })
                  }
                  className="underline underline-offset-4"
                >
                  아이폰 안내
                </Link>
              )}
            </>
          ) : (
            <>
              안드로이드 앱 테스터를 모집합니다.{' '}
              <Link
                href="/tester?from=home_banner"
                onClick={() =>
                  track('tester_invite_clicked', {
                    properties: { surface: 'home', ...getAttribution() },
                  })
                }
                className="font-semibold text-foreground underline underline-offset-4"
              >
                참여 방법 보기
              </Link>
            </>
          )}
        </p>
      </aside>
    )
  }

  if (playStoreLive) {
    return (
      <aside className="rounded-2xl border border-primary/25 bg-primary/5 p-6 sm:p-8">
        <h2 className="text-balance text-xl font-bold leading-snug">
          {appStoreLive
            ? '입주해 Android · iOS 앱이 정식 출시되었습니다'
            : '입주해 Android 앱이 정식 출시되었습니다'}
        </h2>

        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {appStoreLive
            ? '보증금 점검, 퇴실 원상복구 판정, 재계약 5% 상한 계산, 내 전월세 만기일 D-Day 알림까지 Google Play와 App Store에서 무료로 설치해 바로 쓰실 수 있습니다.'
            : '보증금 점검, 퇴실 원상복구 판정, 재계약 5% 상한 계산, 내 전월세 만기일 D-Day 알림까지 Google Play에서 무료로 설치해 바로 쓰실 수 있습니다.'}
        </p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <a
            href={PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              track('install_guide_clicked', {
                properties: { surface: 'home', ...getAttribution() },
              })
            }
            className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
          >
            Google Play에서 무료 다운로드
          </a>
          {appStoreLive ? (
            <a
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                track('install_guide_clicked', {
                  properties: { surface: 'home', ...getAttribution() },
                })
              }
              className="inline-flex items-center justify-center rounded-lg border bg-background px-5 py-3 text-sm font-bold text-foreground transition-colors hover:bg-muted/50"
            >
              App Store에서 무료 다운로드
            </a>
          ) : (
            <Link
              href="/install?from=home_banner"
              onClick={() =>
                track('install_guide_clicked', {
                  properties: { surface: 'home', ...getAttribution() },
                })
              }
              className="inline-flex items-center justify-center rounded-lg border bg-background px-5 py-3 text-sm font-semibold transition-colors hover:bg-muted/50"
            >
              아이폰 홈 화면 추가 안내
            </Link>
          )}
        </div>

        <div className="mt-6 border-t border-primary/15 pt-5">
          <p className="text-xs leading-relaxed text-muted-foreground">
            앱을 설치하지 않아도 보증금 점검과 무료 임대차 도구 8종은 웹에서 가입 없이
            바로 이용할 수 있습니다.
          </p>
        </div>
      </aside>
    )
  }

  return (
    <aside className="rounded-2xl border border-primary/25 bg-primary/5 p-6 sm:p-8">
      <h2 className="text-balance text-xl font-bold leading-snug">
        안드로이드 테스터 12명을 모집합니다
      </h2>

      <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
        보증금을 점검하고 계약 전 확인 일을 정리하는 앱의 정식 출시를 준비하고 있습니다.
        안드로이드와 구글 계정이 있다면 14일 테스트에 참여해 주세요. 계산은 가입 없이
        웹에서도 바로 써볼 수 있습니다.
      </p>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/tester?from=home_banner"
          onClick={() =>
            track('tester_invite_clicked', {
              properties: { surface: 'home', ...getAttribution() },
            })
          }
          className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-3 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
        >
          테스터 참여 방법 보기
        </Link>
        <Link
          href="/check?from=home_banner"
          onClick={() =>
            track('check_started', {
              properties: { surface: 'home', ...getAttribution() },
            })
          }
          className="inline-flex items-center justify-center rounded-lg border bg-background px-5 py-3 text-sm font-semibold transition-colors hover:bg-muted/50"
        >
          웹에서 먼저 써보기
        </Link>
      </div>

      <div className="mt-6 border-t border-primary/15 pt-5">
        <p className="text-xs leading-relaxed text-muted-foreground">
          테스터로 참여하지 않아도 보증금 점검, 후보 비교, 계약 전 확인 기록은 웹에서
          무료로 이용할 수 있습니다.
        </p>
      </div>
    </aside>
  )
}
