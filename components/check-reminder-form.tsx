'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/**
 * 점검 결과 아래의 "잔금일 전날 알림 받기".
 * 이메일과 잔금일만 보낸다. 점검에 넣은 금액은 보내지 않는다.
 */
export function CheckReminderForm() {
  // /check 는 정적 페이지라 서버 설정을 빌드 때 읽으면 굳어 버린다. 열릴 때 물어본다.
  const [enabled, setEnabled] = useState(false)
  const [email, setEmail] = useState('')
  const [day, setDay] = useState('')
  const [consent, setConsent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/check-reminders')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive && data?.enabled === true) setEnabled(true)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!consent) {
      setError('알림 메일 수신에 동의해 주세요.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/check-reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, balanceDay: day, consent: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error ?? '신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        return
      }
      setDone(true)
    } catch {
      setError('네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!enabled) return null

  if (done) {
    return (
      <section role="status" className="rounded-xl border p-4 text-sm">
        <p className="font-semibold">잔금일 전날 알림을 신청했습니다.</p>
        <p className="mt-1 text-muted-foreground">
          확인 메일을 보냈습니다. 그 메일의 링크로 언제든 취소할 수 있습니다. 알림은 한 번만 보내고, 보낸 뒤 이메일 주소를 지웁니다.
        </p>
      </section>
    )
  }

  return (
    <section aria-labelledby="check-reminder-title" className="space-y-3 rounded-xl border p-4">
      <div>
        <h3 id="check-reminder-title" className="text-sm font-bold">잔금일 전날 알림 받기</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          잔금 보내기 전날, 등기부를 다시 확인하라는 메일을 한 번 보내 드립니다. 가입은 필요 없습니다.
        </p>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="reminder-email">이메일</Label>
            <Input id="reminder-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} disabled={submitting} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="reminder-day">잔금일</Label>
            <Input id="reminder-day" type="date" required value={day} onChange={(e) => setDay(e.target.value)} disabled={submitting} />
          </div>
        </div>
        <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            알림 메일을 받기 위해 이메일 주소와 잔금일을 저장하는 데 동의합니다. 알림을 보낸 뒤 바로 지웁니다.{' '}
            <Link href="/privacy" className="underline underline-offset-2">개인정보처리방침</Link>
          </span>
        </label>
        {error ? <p role="alert" className="text-xs text-red-600">{error}</p> : null}
        <Button type="submit" variant="outline" className="w-full" disabled={submitting}>
          {submitting ? '신청 중…' : '알림 신청'}
        </Button>
      </form>
    </section>
  )
}

/**
 * 메일의 "알림 취소" 링크를 누르고 /check?reminder=cancelled 로 돌아왔을 때의 안내.
 * 결과 화면 밖(점검 칸 위)에 둔다. 돌아온 직후에는 결과가 없기 때문이다.
 */
export function CheckReminderNotice() {
  const [state, setState] = useState<string | null>(null)
  useEffect(() => {
    setState(new URLSearchParams(window.location.search).get('reminder'))
  }, [])
  if (state === 'cancelled') {
    return <p role="status" className="rounded-lg border px-4 py-3 text-sm">잔금일 알림을 취소했습니다. 신청 정보는 지웠습니다.</p>
  }
  if (state === 'error') {
    return <p role="alert" className="rounded-lg border px-4 py-3 text-sm">알림을 취소하지 못했습니다. 잠시 후 메일의 링크를 다시 눌러 주세요.</p>
  }
  return null
}
