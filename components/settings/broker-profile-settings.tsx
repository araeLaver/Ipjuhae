'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface OwnProfile {
  slug: string
  displayName: string
  officeName: string | null
  isPublic: boolean
}

type View = 'loading' | 'ready' | 'login' | 'forbidden' | 'error'

const API_PATH = '/api/broker-profile'
const LOGIN_HREF = '/login?redirect=%2Fsettings%2Fbroker-profile'

export function BrokerProfileSettings() {
  const [view, setView] = useState<View>('loading')
  const [profile, setProfile] = useState<OwnProfile | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [officeName, setOfficeName] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const applyProfile = (p: OwnProfile | null) => {
    setProfile(p)
    setDisplayName(p?.displayName ?? '')
    setOfficeName(p?.officeName ?? '')
  }

  const load = useCallback(async () => {
    setView('loading')
    try {
      const res = await fetch(API_PATH)
      if (res.status === 401) return setView('login')
      if (res.status === 403) return setView('forbidden')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      applyProfile(data.profile ?? null)
      setView('ready')
    } catch {
      setView('error')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function save(body: Record<string, unknown>, okText: string) {
    setSaving(true)
    setMessage(null)
    try {
      const res = await fetch(API_PATH, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (res.status === 401) return setView('login')
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setMessage({ kind: 'error', text: data?.error ?? '저장하지 못했어요. 다시 시도해 주세요.' })
        return
      }
      applyProfile(data.profile)
      setMessage({ kind: 'ok', text: okText })
    } catch {
      setMessage({ kind: 'error', text: '저장하지 못했어요. 다시 시도해 주세요.' })
    } finally {
      setSaving(false)
    }
  }

  const saveDetails = () =>
    save({ displayName, officeName: officeName.trim() ? officeName : null }, '저장했어요.')

  const togglePublic = () => {
    if (!profile) return
    save({ isPublic: !profile.isPublic }, profile.isPublic ? '비공개로 바꿨어요.' : '공개했어요.')
  }

  const publicUrl = profile && typeof window !== 'undefined' ? `${window.location.origin}/brokers/${profile.slug}` : ''

  async function copyLink() {
    if (!publicUrl) return
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setMessage({ kind: 'error', text: '복사하지 못했어요. 주소를 직접 선택해 복사해 주세요.' })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">중개사 공개 프로필</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          임차인·임대인이 중개사를 고를 때 볼 수 있는 페이지예요. 직접 공개하기 전까지는 아무에게도 보이지 않아요.
        </p>
      </div>

      {view === 'loading' && (
        <div role="status" aria-label="공개 프로필 설정을 불러오는 중">
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      )}

      {view === 'login' && (
        <Card>
          <CardContent className="space-y-4 pt-6 text-center">
            <p>로그인하면 공개 프로필을 설정할 수 있어요.</p>
            <Link
              href={LOGIN_HREF}
              className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              로그인하기
            </Link>
          </CardContent>
        </Card>
      )}

      {view === 'forbidden' && (
        <Card>
          <CardContent className="pt-6 text-center">
            <p>공인중개사 계정에서만 공개 프로필을 만들 수 있어요.</p>
          </CardContent>
        </Card>
      )}

      {view === 'error' && (
        <Card>
          <CardContent className="space-y-4 pt-6 text-center">
            <p role="alert">설정을 불러오지 못했어요.</p>
            <Button variant="outline" onClick={load}>다시 시도</Button>
          </CardContent>
        </Card>
      )}

      {view === 'ready' && (
        <>
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="space-y-2">
                <Label htmlFor="broker-display-name">표시명</Label>
                <Input
                  id="broker-display-name"
                  value={displayName}
                  maxLength={30}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="예: 김소장"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="broker-office-name">사무소명 (선택)</Label>
                <Input
                  id="broker-office-name"
                  value={officeName}
                  maxLength={50}
                  onChange={(e) => setOfficeName(e.target.value)}
                  placeholder="예: 입주해공인중개사사무소"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                주소·전화번호·이메일은 공개 페이지에 표시하지 않으며, 표시명·사무소명에도 적을 수 없어요.
              </p>
              <Button onClick={saveDetails} disabled={saving || !displayName.trim()}>
                {profile ? '저장' : '프로필 만들기'}
              </Button>
            </CardContent>
          </Card>

          {profile && (
            <Card>
              <CardContent className="space-y-4 pt-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p id="broker-public-label" className="font-medium">공개하기</p>
                    <p id="broker-public-description" className="text-sm text-muted-foreground">
                      켜면 링크를 아는 누구나 볼 수 있어요. 언제든 끌 수 있어요.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={profile.isPublic}
                    aria-labelledby="broker-public-label"
                    aria-describedby="broker-public-description"
                    aria-disabled={saving}
                    onClick={() => !saving && togglePublic()}
                    className={cn(
                      'relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                      profile.isPublic ? 'bg-primary' : 'bg-muted-foreground/40',
                      saving && 'opacity-60',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform',
                        profile.isPublic && 'translate-x-5',
                      )}
                    />
                  </button>
                </div>

                {profile.isPublic && publicUrl && (
                  <div className="space-y-2">
                    <Label htmlFor="broker-public-url">공개 링크</Label>
                    <div className="flex gap-2">
                      <Input id="broker-public-url" value={publicUrl} readOnly onFocus={(e) => e.target.select()} />
                      <Button type="button" variant="outline" onClick={copyLink}>
                        {copied ? '복사됨' : '복사'}
                      </Button>
                    </div>
                  </div>
                )}

                <p className="text-xs text-muted-foreground">
                  공개 페이지에는 표시명·사무소명·가입 연월과, 확인된 거래 수·거래 당사자 평균 별점이 각각 3건 이상일
                  때만 표시돼요. 한줄평 원문과 거래 상대방 정보는 보이지 않아요.
                </p>
              </CardContent>
            </Card>
          )}

          {message && (
            <p
              role={message.kind === 'error' ? 'alert' : 'status'}
              className={cn('text-sm', message.kind === 'error' ? 'text-destructive' : 'text-muted-foreground')}
            >
              {message.text}
            </p>
          )}
        </>
      )}
    </div>
  )
}
