'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  buildChecklistSummaryText,
  CONTRACT_CHECK_ITEMS,
  CONTRACT_PHASES,
  summarizeChecklistProgress,
} from '@/lib/contract-day'
import { RegistryAlertCta } from '@/components/tools/registry-alert-cta'
import { useToolTracking } from '@/hooks/use-tool-tracking'

const STORAGE_KEY = 'ipjuhae_contract_day_checked_v1'

export function ContractDayChecklist() {
  const [checkedIds, setCheckedIds] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const { markUsed, trackCta } = useToolTracking('contract_day', true)

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          setCheckedIds(parsed.filter((v): v is string => typeof v === 'string'))
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [])

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds])
  const progress = useMemo(() => summarizeChecklistProgress(checkedSet), [checkedSet])

  function toggle(id: string) {
    markUsed()
    setCheckedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore storage errors
      }
      return next
    })
    setNotice('')
  }

  function resetAll() {
    setCheckedIds([])
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore storage errors
    }
    setNotice('체크 상태를 초기화했습니다.')
  }

  async function copySummary() {
    markUsed()
    const text = buildChecklistSummaryText(checkedSet)
    try {
      await navigator.clipboard.writeText(text)
      setNotice('체크시트 요약본을 복사했습니다. 메모장이나 카톡 나와의 채팅에 붙여넣어 쓰세요.')
    } catch {
      setNotice('자동 복사가 지원되지 않는 브라우저입니다. 인쇄/PDF 저장 버튼을 이용해 주세요.')
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <header className="space-y-3">
        <span className="inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          무료 · 기기 자동 저장 · 인쇄/PDF 지원
        </span>
        <h1 className="text-balance text-2xl font-bold leading-snug sm:text-3xl">
          전월세 계약 당일 체크시트 &amp; 잔금일 대항력 타임라인
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          부동산 계약금 송금 직전부터 잔금일 전입신고·확정일자·입주 익일 대항력 발생까지, 현장에서
          하나씩 체크하면 보증금 사고의 90% 이상을 예방할 수 있습니다.
        </p>
      </header>

      {/* Progress Bar */}
      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold">
              전체 진행률 {progress.percent}% ({progress.checked}/{progress.total})
            </p>
            <p className="text-xs text-muted-foreground">
              핵심 필수 항목 {progress.criticalChecked}/{progress.criticalTotal}개 완료
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button type="button" size="sm" onClick={() => void copySummary()}>
              요약 복사
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                markUsed()
                window.print()
              }}
            >
              1장 인쇄 / PDF
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={resetAll}>
              초기화
            </Button>
          </div>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
        {notice ? (
          <p role="status" className="text-xs font-semibold text-primary">
            {notice}
          </p>
        ) : null}
      </Card>

      {/* Chronological Phases */}
      {CONTRACT_PHASES.map((phase) => {
        const items = CONTRACT_CHECK_ITEMS.filter((item) => item.phase === phase.id)
        return (
          <Card key={phase.id} className="space-y-3 p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-3">
              <div>
                <span className="text-xs font-bold text-primary">{phase.step}</span>
                <h2 className="text-base font-bold">{phase.title}</h2>
              </div>
              <span className="text-xs text-muted-foreground">{phase.timing}</span>
            </div>

            <div className="space-y-2.5">
              {items.map((item) => {
                const checked = checkedSet.has(item.id)
                return (
                  <label
                    key={item.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
                      checked ? 'border-emerald-200 bg-emerald-50/50' : 'hover:bg-muted/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(item.id)}
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.critical ? (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                            필수
                          </span>
                        ) : null}
                        <span
                          className={`text-sm font-semibold ${
                            checked ? 'text-muted-foreground line-through' : 'text-foreground'
                          }`}
                        >
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {item.detail}
                      </p>
                    </div>
                  </label>
                )
              })}
            </div>
          </Card>
        )
      })}

      <div className="print:hidden">
        <RegistryAlertCta sourceTag="contract_day" />
      </div>

      <div className="flex flex-wrap gap-3 text-sm print:hidden">
        <Link
          href="/check"
          onClick={trackCta}
          className="rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground"
        >
          보증금·등기부 10초 안전 진단 →
        </Link>
        <Link
          href="/tools/special-terms"
          onClick={trackCta}
          className="rounded-md border px-4 py-2.5 font-semibold text-primary"
        >
          필수 특약 · 중개사 문자 생성 →
        </Link>
        <Link
          href="/demo/trust-card"
          onClick={trackCta}
          className="rounded-md border px-4 py-2.5 font-semibold text-primary"
        >
          특허 Trust Card 10초 체험 →
        </Link>
      </div>
    </div>
  )
}
