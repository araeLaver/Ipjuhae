'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  buildChecklistSummaryText,
  CONTRACT_DAY_KEY,
  CONTRACT_CHECK_ITEMS,
  CONTRACT_PHASES,
  summarizeChecklistProgress,
} from '@/lib/contract-day'
import { RegistryAlertCta } from '@/components/tools/registry-alert-cta'
import { useToolTracking } from '@/hooks/use-tool-tracking'
import { downloadBalanceDayIcs, isValidIsoDate } from '@/lib/calendar-ics'
import { loadRegistryBaseline, type StoredBaseline } from '@/lib/registry-diff'

export function ContractDayChecklist() {
  const [checkedIds, setCheckedIds] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const { markUsed, trackCta } = useToolTracking('contract_day', true)
  // 잔금일과 등기부 기준. 잔금일은 저장하지 않고, 측정 이벤트도 보내지 않는다.
  const [balanceDate, setBalanceDate] = useState('')
  const [icsNotice, setIcsNotice] = useState('')
  const [baseline, setBaseline] = useState<StoredBaseline>({ snapshot: null, corrupted: false })

  useEffect(() => {
    try {
      setBaseline(loadRegistryBaseline(window.localStorage))
    } catch {
      // 저장소를 쓸 수 없으면 기준이 없는 것으로 본다
    }
  }, [])

  function downloadIcs() {
    if (!isValidIsoDate(balanceDate)) {
      setIcsNotice('잔금일을 먼저 골라 주세요.')
      return
    }
    try {
      downloadBalanceDayIcs(balanceDate)
      setIcsNotice('캘린더 파일을 내려받았습니다. 파일을 열어 캘린더에 추가하세요.')
    } catch {
      setIcsNotice('캘린더 파일을 만들지 못했습니다. 다른 브라우저에서 다시 시도해 주세요.')
    }
  }

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CONTRACT_DAY_KEY)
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
        window.localStorage.setItem(CONTRACT_DAY_KEY, JSON.stringify(next))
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
      window.localStorage.removeItem(CONTRACT_DAY_KEY)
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

      <Card
        className="space-y-3 p-5 print:hidden sm:p-6"
        role="region"
        aria-label="잔금일 등기부 다시 확인"
      >
        <div>
          <h2 className="text-base font-bold">잔금일에 등기부 다시 확인하기</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            계약 뒤 잔금일 사이에 근저당이나 가압류가 새로 생길 수 있습니다. 잔금일을 캘린더에 넣어
            두고, 그날 등기부를 새로 떼어 직접 확인하세요. 입주해는 등기부를 자동으로 조회하지
            않습니다.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-xs font-semibold">
            <span className="block">잔금일</span>
            <input
              type="date"
              value={balanceDate}
              onChange={(e) => {
                setBalanceDate(e.target.value)
                setIcsNotice('')
              }}
              className="h-9 rounded-md border bg-background px-2 text-sm"
            />
          </label>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!isValidIsoDate(balanceDate)}
            onClick={downloadIcs}
          >
            캘린더 파일(.ics) 받기
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          잔금일 종일 일정과 전날 오전 9시 알림이 들어갑니다. 주소나 금액은 넣지 않습니다.
        </p>
        {icsNotice ? (
          <p role="status" className="text-xs font-semibold text-primary">
            {icsNotice}
          </p>
        ) : null}

        <div className="rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed">
          {baseline.snapshot ? (
            <p>
              {new Date(baseline.snapshot.checkedAt).toLocaleDateString('ko-KR')}에 저장한 계약 전
              기준이 있습니다. 잔금일에 새로 뗀 등기부를 보증금 진단에서 다시 분석하고 ‘기준과
              비교’를 누르세요.
            </p>
          ) : baseline.corrupted ? (
            <p>
              저장된 계약 전 기준을 읽지 못했습니다. 보증금 진단에서 계약 전 등기부를 다시 분석해
              저장해 주세요.
            </p>
          ) : (
            <p>
              아직 계약 전 기준이 없습니다. 보증금 진단에서 등기부를 분석한 뒤 ‘계약 전 기준으로
              저장’을 눌러 두면, 잔금일에 새 등기부와 비교할 수 있습니다.
            </p>
          )}
          <Link href="/check" className="mt-2 inline-block font-semibold text-primary underline underline-offset-4">
            {baseline.snapshot ? '새 등기부로 기준과 비교하기 →' : '등기부 분석하고 기준 저장하기 →'}
          </Link>
          <p className="mt-2 text-muted-foreground">
            비교 결과와 상관없이 원본 등기부를 꼭 직접 확인하세요.
          </p>
        </div>
      </Card>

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
