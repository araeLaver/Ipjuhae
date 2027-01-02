'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { StarRating } from '@/components/ui/star-rating'
import { Textarea } from '@/components/ui/textarea'
import type { ReviewTarget, TargetKey } from '@/lib/review-requests'

interface Draft {
  rating: number
  comment: string
}

export function ReviewRequestForm({ token, targets }: { token: string; targets: ReviewTarget[] }) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(
      targets.map((t) => [t.key, { rating: t.existing?.rating ?? 0, comment: t.existing?.comment ?? '' }])
    )
  )
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const update = (key: TargetKey, patch: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))

  const chosen = targets.filter((t) => drafts[t.key]?.rating > 0)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (chosen.length === 0) {
      setMessage({ kind: 'error', text: '별점을 하나 이상 골라 주세요.' })
      return
    }
    setSaving(true)
    setMessage(null)
    try {
      const res = await fetch(`/api/reviews/request/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviews: chosen.map((t) => ({
            target: t.key,
            rating: drafts[t.key].rating,
            comment: drafts[t.key].comment.trim() || undefined,
          })),
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setMessage({ kind: 'error', text: data?.error ?? '저장하지 못했어요. 다시 시도해 주세요.' })
        return
      }
      setMessage({ kind: 'ok', text: '평가를 남겼어요. 고맙습니다.' })
    } catch {
      setMessage({ kind: 'error', text: '저장하지 못했어요. 다시 시도해 주세요.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {targets.map((t) => {
        const draft = drafts[t.key]
        return (
          <Card key={t.key}>
            <CardContent className="space-y-3 pt-6">
              <div>
                <p className="text-sm font-medium">{t.label}</p>
                {t.existing && <p className="text-xs text-muted-foreground">전에 남긴 평가를 고칠 수 있어요.</p>}
              </div>
              <StarRating value={draft.rating} onChange={(rating) => update(t.key, { rating })} size="lg" />
              <div>
                <Textarea
                  aria-label={`${t.label} 한줄평`}
                  placeholder="한줄평 (선택, 200자 이내, 공개되지 않아요)"
                  value={draft.comment}
                  onChange={(e) => update(t.key, { comment: e.target.value })}
                  maxLength={200}
                  rows={2}
                  className="resize-none"
                />
                <p className="mt-1 text-right text-xs text-muted-foreground">{draft.comment.length}/200</p>
              </div>
            </CardContent>
          </Card>
        )
      })}

      {message && (
        <p role="status" className={message.kind === 'ok' ? 'text-sm text-primary' : 'text-sm text-destructive'}>
          {message.text}
        </p>
      )}

      <Button type="submit" disabled={saving || chosen.length === 0} className="w-full">
        {saving ? '저장 중…' : '평가 남기기'}
      </Button>
    </form>
  )
}
