'use client'

import { useMemo, useState } from 'react'
import { Check, Copy, AlertTriangle, CheckCircle2, CalendarClock } from 'lucide-react'
import {
  buildRenewalMessage,
  calculateRenewal5Pct,
  DEFAULT_CONVERSION_RATE_PCT,
  formatManwonSimple,
  type RenewalMessageKind,
} from '@/lib/renewal-5pct'
import { AskCommunityCta } from '@/components/tools/ask-community-cta'
import { useToolTracking } from '@/hooks/use-tool-tracking'

const PRESETS = [
  {
    label: '전세 3억 → 3억 3천 요구 (초과 예시)',
    curDep: 30000,
    curRent: 0,
    propDep: 33000,
    propRent: 0,
  },
  {
    label: '전세 2억 → 반전세 1.5억/35만 요구',
    curDep: 20000,
    curRent: 0,
    propDep: 15000,
    propRent: 35,
  },
  {
    label: '월세 1천/70 → 1천/78 요구',
    curDep: 1000,
    curRent: 70,
    propDep: 1000,
    propRent: 78,
  },
] as const

export function Renewal5PctCalculator() {
  const [curDep, setCurDep] = useState('30000')
  const [curRent, setCurRent] = useState('0')
  const [propDep, setPropDep] = useState('33000')
  const [propRent, setPropRent] = useState('0')
  const [convRate, setConvRate] = useState(String(DEFAULT_CONVERSION_RATE_PCT))
  const [expiryDate, setExpiryDate] = useState('')
  const [msgKind, setMsgKind] = useState<RenewalMessageKind>('negotiate_cap')
  const [copied, setCopied] = useState(false)

  const result = useMemo(
    () =>
      calculateRenewal5Pct({
        currentDepositManwon: Number(curDep) || 0,
        currentMonthlyManwon: Number(curRent) || 0,
        proposedDepositManwon: Number(propDep) || 0,
        proposedMonthlyManwon: Number(propRent) || 0,
        conversionRatePct: Number(convRate) || DEFAULT_CONVERSION_RATE_PCT,
        expiryDate,
      }),
    [curDep, curRent, propDep, propRent, convRate, expiryDate]
  )

  const draftMessage = useMemo(
    () => buildRenewalMessage(msgKind, result),
    [msgKind, result]
  )

  // 현재 조건과 요구 조건이 둘 다 있어야 비교 결과가 의미 있다.
  const { markUsed, trackCta } = useToolTracking(
    'renewal_5pct',
    (Number(curDep) > 0 || Number(curRent) > 0) && (Number(propDep) > 0 || Number(propRent) > 0)
  )

  const handleCopy = async () => {
    markUsed()
    try {
      await navigator.clipboard.writeText(draftMessage)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard errors in restricted browsers
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-3">
        <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
          가입 없이 무료 · 입력값 서버 저장 X
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          임대차 재계약 5% 상한 · 계약갱신청구권 계산기
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
          전세·월세·반전세 재계약 시 집주인이 요구한 인상액이 법정 5% 상한을 넘는지 3초 만에 판정하고, 증거력이 남는 계약갱신청구권 통보·조정 카톡 초안까지 복사하세요.
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setCurDep(String(p.curDep))
                setCurRent(String(p.curRent))
                setPropDep(String(p.propDep))
                setPropRent(String(p.propRent))
                markUsed()
              }}
              className="rounded-full border bg-card px-3 py-1.5 text-xs font-medium hover:border-primary hover:text-primary transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>
      </header>

      {/* Input Grid */}
      <section onChange={markUsed} className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border bg-card p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">1. 현재 계약 조건 (만 원)</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold">
              <span>현재 보증금 (만 원)</span>
              <input
                type="number"
                min={0}
                value={curDep}
                onChange={(e) => setCurDep(e.target.value)}
                className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold">
              <span>현재 월세 (만 원)</span>
              <input
                type="number"
                min={0}
                value={curRent}
                onChange={(e) => setCurRent(e.target.value)}
                className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs font-semibold">
            <span>계약 만기일 (선택 — 통보 가능 기간 자동 계산)</span>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm"
            />
          </label>
        </div>

        <div className="rounded-2xl border bg-card p-5 space-y-4">
          <h2 className="text-sm font-bold text-foreground">2. 집주인 재계약 요구 조건 (만 원)</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold">
              <span>요구 보증금 (만 원)</span>
              <input
                type="number"
                min={0}
                value={propDep}
                onChange={(e) => setPropDep(e.target.value)}
                className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold">
              <span>요구 월세 (만 원)</span>
              <input
                type="number"
                min={0}
                value={propRent}
                onChange={(e) => setPropRent(e.target.value)}
                className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs font-semibold">
            <span>전월세 전환율 (법정 상한 기본 {DEFAULT_CONVERSION_RATE_PCT}%)</span>
            <input
              type="number"
              step="0.1"
              min={0.5}
              max={20}
              value={convRate}
              onChange={(e) => setConvRate(e.target.value)}
              className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Result Banner */}
      <section
        className={`rounded-2xl border-2 p-6 space-y-4 ${
          result.isOverCap
            ? 'border-rose-500/50 bg-rose-50/70 dark:bg-rose-950/25'
            : 'border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-950/25'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {result.isOverCap ? (
              <AlertTriangle className="h-6 w-6 text-rose-600 dark:text-rose-400" />
            ) : (
              <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            )}
            <h2 className="text-lg sm:text-xl font-extrabold">
              {result.isOverCap
                ? `법정 5% 상한 초과 (실질 인상률 ${result.effectiveIncreasePct}%)`
                : `법정 5% 상한 이내 (실질 인상률 ${result.effectiveIncreasePct}%)`}
            </h2>
          </div>
          {result.isOverCap && (
            <span className="rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">
              2년 기준 약 {result.excessTwoYearManwon.toLocaleString('ko-KR')}만 원 절감 가능
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-background/90 border p-4 space-y-1">
            <p className="text-xs text-muted-foreground">월세 유지 시 최대 보증금</p>
            <p className="text-lg font-extrabold tabular-nums">
              {formatManwonSimple(result.maxDepositAtCurrentMonthly)}
            </p>
          </div>
          <div className="rounded-xl bg-background/90 border p-4 space-y-1">
            <p className="text-xs text-muted-foreground">제안 보증금 기준 최대 월세</p>
            <p className="text-lg font-extrabold tabular-nums">
              월 {result.maxMonthlyAtProposedDeposit.toLocaleString('ko-KR')}만 원
            </p>
          </div>
          <div className="rounded-xl bg-background/90 border p-4 space-y-1">
            <p className="text-xs text-muted-foreground">5% 초과 월 부담액</p>
            <p className="text-lg font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
              {result.isOverCap
                ? `월 +${result.excessMonthlyManwon.toLocaleString('ko-KR')}만 원`
                : '초과 없음 (0원)'}
            </p>
          </div>
        </div>

        {result.renewalWindow && (
          <div className="flex items-start gap-2.5 rounded-xl bg-background/90 border p-4 text-xs sm:text-sm">
            <CalendarClock className="h-5 w-5 shrink-0 text-primary mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">
                계약갱신청구권 통보 가능 기간: {result.renewalWindow.startDate} ~{' '}
                {result.renewalWindow.endDate}
              </p>
              <p className="text-muted-foreground">
                {result.renewalWindow.status === 'open_now' &&
                  `지금 바로 통보할 수 있는 기간입니다! 마감일까지 ${result.renewalWindow.daysUntilEnd}일 남았습니다.`}
                {result.renewalWindow.status === 'before_window' &&
                  '아직 만기 6개월 전 이전입니다. 시작일 이후에 문자·카톡으로 정식 통보하세요.'}
                {result.renewalWindow.status === 'expired_or_implicit' &&
                  '만기 2개월 전이 지났습니다. 양측 별도 통지가 없었다면 묵시적 갱신(종전 조건 동일)이 성립했을 가능성이 높습니다.'}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Copyable Message Generator */}
      <section className="rounded-2xl border bg-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">집주인에게 보내는 카톡·문자 초안</h2>
            <p className="text-xs text-muted-foreground">
              통보 사실이 남도록 문자·카톡 발송 후 상대방 확인 회신을 보관하세요.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['negotiate_cap', '5% 상한 조정 요청'],
                ['exercise_right', '계약갱신청구권 행사'],
                ['implicit_terminate', '묵시적 갱신 해지'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setMsgKind(k)
                  markUsed()
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                  msgKind === k
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background hover:bg-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <pre className="whitespace-pre-wrap rounded-xl bg-muted/50 border p-4 text-xs sm:text-sm leading-relaxed font-sans">
          {draftMessage}
        </pre>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:opacity-90"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? '복사되었습니다!' : '카톡·문자 초안 복사하기'}
        </button>
      </section>

      <AskCommunityCta
        toolKey="renewal-5pct"
        onAction={trackCta}
        heading="집주인이 실거주를 이유로 거절하거나 5% 이상을 요구하나요?"
        description="비슷한 재계약·갱신 거절 경험을 익명으로 공유하고 대처 방법을 질문해 보세요."
      />

      <p className="text-xs text-muted-foreground leading-relaxed">
        ※ 안내: 본 계산기는 주택임대차보호법상 5% 증액 상한 및 전월세 전환율 일반 기준을 바탕으로 한 참고 도구이며, 개별 계약의 특수 조건(임대인 실거주, 과거 갱신권 사용 여부 등)에 따라 법적 판단이 달라질 수 있습니다.
      </p>
    </div>
  )
}
