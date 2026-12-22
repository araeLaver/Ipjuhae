'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
// 타입만 가져온다. 값을 가져오면 DB 모듈이 브라우저 번들에 들어온다.
import type { NotificationType } from '@/lib/notifications'

/**
 * 실제로 이메일이 나가는 종류만 둔다.
 * `lib/notifications.ts`의 EMAIL_ELIGIBLE_TYPES, 설정 API의 CONFIGURABLE_TYPES와 같아야 한다.
 */
const EMAIL_SETTINGS = [
  { type: 'new_message', label: '새 메시지', description: '상대방이 메시지를 보냈을 때' },
  // 현재 이 종류로 나가는 메일은 만료 안내뿐이다 (app/api/cron/references).
  { type: 'reference_request', label: '추천서 요청 만료', description: '보낸 추천서 요청의 기한이 지났을 때' },
  { type: 'reference_completed', label: '추천서 도착', description: '집주인이 추천서를 작성했을 때' },
  { type: 'verification_approved', label: '서류 인증 완료', description: '제출한 서류가 승인됐을 때' },
  { type: 'verification_rejected', label: '서류 재확인 요청', description: '제출한 서류가 반려됐을 때' },
] as const satisfies ReadonlyArray<{ type: NotificationType; label: string; description: string }>

type EmailSettingType = (typeof EMAIL_SETTINGS)[number]['type']
type Preferences = Record<EmailSettingType, boolean>
type View = 'loading' | 'ready' | 'login' | 'error'

const API_PATH = '/api/notifications/preferences'
const LOGIN_HREF = '/login?redirect=%2Fsettings%2Fnotifications'

function isPreferences(value: unknown): value is Preferences {
  if (!value || typeof value !== 'object') return false
  return EMAIL_SETTINGS.every(({ type }) => typeof (value as Record<string, unknown>)[type] === 'boolean')
}

export function NotificationSettings() {
  const [view, setView] = useState<View>('loading')
  const [preferences, setPreferences] = useState<Preferences | null>(null)
  const [saving, setSaving] = useState<Partial<Preferences>>({})
  const [failed, setFailed] = useState<Partial<Preferences>>({})

  const load = useCallback(async () => {
    setView('loading')
    try {
      const res = await fetch(API_PATH)
      if (res.status === 401) {
        setView('login')
        return
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      // 값이 빠진 응답을 "켜짐"으로 짐작해 보여주지 않는다.
      if (!isPreferences(data?.preferences)) throw new Error('Invalid response')
      setPreferences(data.preferences)
      setView('ready')
    } catch {
      setView('error')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function toggle(type: EmailSettingType) {
    if (!preferences || saving[type]) return
    const previous = preferences[type]
    const next = !previous
    // 여러 항목을 잇달아 눌러도 서로 덮어쓰지 않도록 누른 항목만 바꾸고 보낸다.
    const apply = (value: boolean) => setPreferences((prev) => prev && { ...prev, [type]: value })

    apply(next)
    setSaving((prev) => ({ ...prev, [type]: true }))
    setFailed((prev) => ({ ...prev, [type]: false }))
    try {
      const res = await fetch(API_PATH, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: { [type]: next } }),
      })
      if (res.status === 401) {
        apply(previous)
        setView('login')
        return
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
    } catch {
      apply(previous)
      setFailed((prev) => ({ ...prev, [type]: true }))
    } finally {
      setSaving((prev) => ({ ...prev, [type]: false }))
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">알림 설정</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          이메일로 받을 알림을 고르세요. 꺼도 앱 안 알림은 그대로 남아요.
        </p>
      </div>

      {view === 'loading' && (
        <div role="status" aria-label="알림 설정을 불러오는 중">
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      )}

      {view === 'login' && (
        <Card>
          <CardContent className="space-y-4 pt-6 text-center">
            <p>로그인하면 알림을 설정할 수 있어요.</p>
            <Link
              href={LOGIN_HREF}
              className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              로그인하기
            </Link>
          </CardContent>
        </Card>
      )}

      {view === 'error' && (
        <Card>
          <CardContent className="space-y-4 pt-6 text-center">
            <p role="alert">알림 설정을 불러오지 못했어요.</p>
            <Button variant="outline" onClick={load}>다시 시도</Button>
          </CardContent>
        </Card>
      )}

      {view === 'ready' && preferences && (
        <Card>
          <CardContent className="divide-y py-2">
            {EMAIL_SETTINGS.map(({ type, label, description }) => {
              const enabled = preferences[type]
              return (
                <div key={type} className="py-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p id={`${type}-label`} className="font-medium">{label}</p>
                      <p id={`${type}-description`} className="text-sm text-muted-foreground">{description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-labelledby={`${type}-label`}
                      aria-describedby={`${type}-description`}
                      aria-disabled={Boolean(saving[type])}
                      onClick={() => toggle(type)}
                      className={cn(
                        'relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                        enabled ? 'bg-primary' : 'bg-muted-foreground/40',
                        saving[type] && 'opacity-60',
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform',
                          enabled && 'translate-x-5',
                        )}
                      />
                    </button>
                  </div>
                  {failed[type] && (
                    <p role="alert" className="mt-2 text-sm text-destructive">
                      저장하지 못했어요. 다시 시도해 주세요.
                    </p>
                  )}
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
