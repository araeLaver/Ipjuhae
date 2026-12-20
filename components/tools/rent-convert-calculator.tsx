'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { RegistryAlertCta } from '@/components/tools/registry-alert-cta'
import { useToolTracking } from '@/hooks/use-tool-tracking'
import {
  DEFAULT_LEGAL_CAP_RATE,
  DEFAULT_LOAN_RATE,
  RentConvertMode,
  buildRentNegotiationMessage,
  convertJeonseToMonthly,
  convertMonthlyToJeonse,
  formatManwon,
} from '@/lib/rent-convert'

function parseNum(value: string): number {
  const cleaned = value.replace(/[^0-9.]/g, '')
  const parsed = Number.parseFloat(cleaned)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

export function RentConvertCalculator() {
  const [mode, setMode] = useState<RentConvertMode>('jeonse_to_monthly')
  const [jeonseStr, setJeonseStr] = useState('30000')
  const [targetDepositStr, setTargetDepositStr] = useState('10000')
  const [currentDepositStr, setCurrentDepositStr] = useState('5000')
  const [monthlyRentStr, setMonthlyRentStr] = useState('80')
  const [conversionRateStr, setConversionRateStr] = useState(String(DEFAULT_LEGAL_CAP_RATE))
  const [legalCapStr, setLegalCapStr] = useState(String(DEFAULT_LEGAL_CAP_RATE))
  const [loanRateStr, setLoanRateStr] = useState(String(DEFAULT_LOAN_RATE))
  const [copied, setCopied] = useState(false)

  const conversionRatePct = parseNum(conversionRateStr)
  const legalCapRatePct = parseNum(legalCapStr)
  const loanRatePct = parseNum(loanRateStr)

  const j2m = useMemo(
    () =>
      convertJeonseToMonthly({
        jeonseManwon: parseNum(jeonseStr),
        targetDepositManwon: parseNum(targetDepositStr),
        conversionRatePct,
        legalCapRatePct,
        loanRatePct,
      }),
    [jeonseStr, targetDepositStr, conversionRatePct, legalCapRatePct, loanRatePct]
  )

  const m2j = useMemo(
    () =>
      convertMonthlyToJeonse({
        currentDepositManwon: parseNum(currentDepositStr),
        monthlyRentManwon: parseNum(monthlyRentStr),
        conversionRatePct,
        loanRatePct,
      }),
    [currentDepositStr, monthlyRentStr, conversionRatePct, loanRatePct]
  )

  const negotiationText = useMemo(() => {
    if (mode === 'jeonse_to_monthly') {
      return buildRentNegotiationMessage({
        mode,
        depositManwon: parseNum(targetDepositStr),
        monthlyRentManwon: j2m.monthlyRentManwon,
        conversionRatePct,
      })
    }
    return buildRentNegotiationMessage({
      mode,
      depositManwon: parseNum(currentDepositStr),
      monthlyRentManwon: parseNum(monthlyRentStr),
      conversionRatePct,
      equivalentJeonseManwon: m2j.equivalentJeonseManwon,
    })
  }, [
    mode,
    targetDepositStr,
    j2m.monthlyRentManwon,
    currentDepositStr,
    monthlyRentStr,
    conversionRatePct,
    m2j.equivalentJeonseManwon,
  ])

  const { markUsed, trackCta } = useToolTracking(
    'rent_convert',
    mode === 'jeonse_to_monthly' ? j2m.monthlyRentManwon > 0 : m2j.equivalentJeonseManwon > 0
  )

  async function handleCopyNegotiation() {
    markUsed()
    try {
      await navigator.clipboard.writeText(negotiationText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  function applyPreset(preset: 'j300_to_100' | 'j200_to_50' | 'm50_80') {
    setCopied(false)
    markUsed()
    if (preset === 'j300_to_100') {
      setMode('jeonse_to_monthly')
      setJeonseStr('30000')
      setTargetDepositStr('10000')
      setConversionRateStr('4.5')
      return
    }
    if (preset === 'j200_to_50') {
      setMode('jeonse_to_monthly')
      setJeonseStr('20000')
      setTargetDepositStr('5000')
      setConversionRateStr('5.0')
      return
    }
    setMode('monthly_to_jeonse')
    setCurrentDepositStr('5000')
    setMonthlyRentStr('80')
    setConversionRateStr('5.0')
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header className="space-y-3">
        <p className="text-xs font-bold tracking-wide text-primary">
          가입 없이 무료 · 전월세 전환율 · 반전세 안전 계산기
        </p>
        <h1 className="text-balance text-2xl font-bold leading-tight sm:text-3xl">
          전월세 전환율 · 반전세 적정 월세 계산기
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          전세를 반전세·월세로 낮출 때 적정 월세가 얼마인지, 월세를 전세로 환산하면 얼마짜리 집인지
          법정 상한 전환율과 내 전세대출 금리 기준으로 3초 만에 비교하세요.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === 'jeonse_to_monthly' ? 'default' : 'outline'}
          onClick={() => {
            setMode('jeonse_to_monthly')
            markUsed()
          }}
        >
          전세 → 반전세 · 월세 전환
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === 'monthly_to_jeonse' ? 'default' : 'outline'}
          onClick={() => {
            setMode('monthly_to_jeonse')
            markUsed()
          }}
        >
          월세 → 전세 환산
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-muted-foreground">빠른 예시:</span>
        <button
          type="button"
          onClick={() => applyPreset('j300_to_100')}
          className="rounded-full border px-3 py-1 hover:border-primary hover:text-primary"
        >
          전세 3억 → 보증금 1억
        </button>
        <button
          type="button"
          onClick={() => applyPreset('j200_to_50')}
          className="rounded-full border px-3 py-1 hover:border-primary hover:text-primary"
        >
          전세 2억 → 보증금 5천
        </button>
        <button
          type="button"
          onClick={() => applyPreset('m50_80')}
          className="rounded-full border px-3 py-1 hover:border-primary hover:text-primary"
        >
          보증금 5천 · 월세 80만
        </button>
      </div>

      <Card onChange={markUsed} className="space-y-4 p-5 sm:p-6">
        {mode === 'jeonse_to_monthly' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-foreground">기존 전세금 (만원)</span>
              <Input
                inputMode="numeric"
                aria-label="기존 전세금 (만원)"
                value={jeonseStr}
                onChange={(e) => setJeonseStr(e.target.value)}
                placeholder="30000"
              />
              <span className="block text-xs text-primary">{formatManwon(parseNum(jeonseStr))}</span>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-foreground">원하는 보증금 (만원)</span>
              <Input
                inputMode="numeric"
                aria-label="원하는 보증금 (만원)"
                value={targetDepositStr}
                onChange={(e) => setTargetDepositStr(e.target.value)}
                placeholder="10000"
              />
              <span className="block text-xs text-primary">
                {formatManwon(parseNum(targetDepositStr))}
              </span>
            </label>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-foreground">현재 보증금 (만원)</span>
              <Input
                inputMode="numeric"
                aria-label="현재 보증금 (만원)"
                value={currentDepositStr}
                onChange={(e) => setCurrentDepositStr(e.target.value)}
                placeholder="5000"
              />
              <span className="block text-xs text-primary">
                {formatManwon(parseNum(currentDepositStr))}
              </span>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-foreground">월세 (만원)</span>
              <Input
                inputMode="decimal"
                aria-label="월세 (만원)"
                value={monthlyRentStr}
                onChange={(e) => setMonthlyRentStr(e.target.value)}
                placeholder="80"
              />
              <span className="block text-xs text-primary">
                월 {formatManwon(parseNum(monthlyRentStr))}
              </span>
            </label>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-foreground">적용 전환율 (%)</span>
            <Input
              inputMode="decimal"
              aria-label="적용 전환율 (%)"
              value={conversionRateStr}
              onChange={(e) => setConversionRateStr(e.target.value)}
              placeholder="4.5"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-foreground">비교 전세대출 금리 (%)</span>
            <Input
              inputMode="decimal"
              aria-label="비교 전세대출 금리 (%)"
              value={loanRateStr}
              onChange={(e) => setLoanRateStr(e.target.value)}
              placeholder="3.8"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-foreground">법정 상한 기준 (%)</span>
            <Input
              inputMode="decimal"
              aria-label="법정 상한 기준 (%)"
              value={legalCapStr}
              onChange={(e) => setLegalCapStr(e.target.value)}
              placeholder="4.5"
            />
          </label>
        </div>
      </Card>

      {mode === 'jeonse_to_monthly' ? (
        <Card className="space-y-4 border-primary/30 bg-primary/5 p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-primary">적정 월세 계산 결과 ({conversionRatePct}% 기준)</p>
              <p className="mt-1 text-3xl font-extrabold text-foreground">
                월 {formatManwon(j2m.monthlyRentManwon)}
              </p>
            </div>
            <div className="text-right text-xs text-muted-foreground">
              <p>전환 보증금: {formatManwon(j2m.convertedPrincipalManwon)}</p>
              <p className="mt-0.5">연간 월세 합계: {formatManwon(j2m.annualRentManwon)}</p>
            </div>
          </div>

          {j2m.exceedsLegalCap ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
              <strong>법정 상한({j2m.legalCapRatePct}%) 초과 안내:</strong> 기존 계약 갱신·전환 시
              법정 상한 기준 월세는 <strong>월 {formatManwon(j2m.legalCapMonthlyManwon)}</strong>으로,
              현재 입력 전환율보다 매월 <strong>{formatManwon(j2m.monthlyExcessOverCapManwon)}</strong>{' '}
              높습니다. (단, 신규 계약에는 법정 상한이 강제되지 않으며 시중 전환율로 협의합니다.)
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900">
              법정 상한({j2m.legalCapRatePct}%) 이내의 합리적인 전환율입니다. 보증금 노출을{' '}
              <strong>{formatManwon(j2m.depositRiskReductionManwon)}</strong> 줄여 깡통전세 위험도
              함께 낮출 수 있습니다.
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border bg-background p-4 text-xs">
              <p className="font-bold text-foreground">전세대출({j2m.loanRatePct}%) vs 반전세 월세</p>
              <p className="mt-1.5 text-muted-foreground">
                전세대출 월 이자 약 <strong>{formatManwon(j2m.loanMonthlyInterestManwon)}</strong> vs
                반전세 월세 <strong>{formatManwon(j2m.monthlyRentManwon)}</strong>
              </p>
              <p className="mt-1 font-semibold text-primary">
                {j2m.cheaperOption === 'loan'
                  ? `이자만 보면 전세대출이 연 약 ${formatManwon(Math.abs(j2m.annualDiffVsLoanManwon))} 유리`
                  : j2m.cheaperOption === 'monthly'
                    ? `반전세 월세가 연 약 ${formatManwon(Math.abs(j2m.annualDiffVsLoanManwon))} 더 유리`
                    : '전세대출 이자와 월세 부담이 동일합니다'}
              </p>
            </div>
            <div className="rounded-xl border bg-background p-4 text-xs">
              <p className="font-bold text-foreground">보증금 위험 절감 효과</p>
              <p className="mt-1.5 text-muted-foreground">
                전세금 대신 보증금 <strong>{formatManwon(parseNum(targetDepositStr))}</strong>만 맡기면
                경매·미반환 노출 금액이{' '}
                <strong className="text-foreground">{formatManwon(j2m.depositRiskReductionManwon)}</strong>{' '}
                줄어듭니다.
              </p>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-muted-foreground">전환율별 월세 비교표</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {j2m.rateTable.map((row) => (
                <div key={row.ratePct} className="rounded-lg border bg-background p-3 text-center">
                  <p className="text-[11px] font-semibold text-muted-foreground">연 {row.ratePct}%</p>
                  <p className="mt-1 text-sm font-bold text-foreground">
                    월 {formatManwon(row.monthlyRentManwon)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </Card>
      ) : (
        <Card className="space-y-4 border-primary/30 bg-primary/5 p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-primary">전세 환산 보증금 ({conversionRatePct}% 기준)</p>
              <p className="mt-1 text-3xl font-extrabold text-foreground">
                약 {formatManwon(m2j.equivalentJeonseManwon)}
              </p>
            </div>
            <div className="text-right text-xs text-muted-foreground">
              <p>월세 환산 보증금: {formatManwon(m2j.impliedAdditionalDepositManwon)}</p>
              <p className="mt-0.5">연간 월세 지출: {formatManwon(m2j.annualRentManwon)}</p>
            </div>
          </div>

          <div className="rounded-xl border bg-background p-4 text-xs">
            <p className="font-bold text-foreground">전세대출({m2j.loanRatePct}%) 대비 현금흐름 비교</p>
            <p className="mt-1 text-muted-foreground">
              추가 보증금 {formatManwon(m2j.impliedAdditionalDepositManwon)}을 연 {m2j.loanRatePct}%로
              대출 시 월 이자는 약 <strong>{formatManwon(m2j.loanMonthlyForAdditionalManwon)}</strong>
              입니다.
            </p>
            <p className="mt-1 font-semibold text-primary">
              {m2j.cheaperOption === 'loan'
                ? `전세대출 전환 시 연 약 ${formatManwon(Math.abs(m2j.annualDiffVsLoanManwon))} 절약 (단, 보증금 안전성·HUG 가입 여부 필수 확인)`
                : m2j.cheaperOption === 'monthly'
                  ? `현재 월세 조건이 전세대출보다 연 약 ${formatManwon(Math.abs(m2j.annualDiffVsLoanManwon))} 유리`
                  : '현재 월세와 전세대출 월 이자가 동일합니다'}
            </p>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-muted-foreground">전환율별 환산 전세가 비교</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {m2j.rateTable.map((row) => (
                <div key={row.ratePct} className="rounded-lg border bg-background p-3 text-center">
                  <p className="text-[11px] font-semibold text-muted-foreground">연 {row.ratePct}%</p>
                  <p className="mt-1 text-sm font-bold text-foreground">
                    {formatManwon(row.equivalentJeonseManwon)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      <Card className="space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-primary">바로 복사해서 보내기</p>
            <h2 className="text-base font-bold">집주인 · 중개사 반전세 조건 협상 카톡 초안</h2>
          </div>
          <Button type="button" size="sm" onClick={handleCopyNegotiation}>
            {copied ? '복사 완료!' : '협상 문자 복사'}
          </Button>
        </div>
        <pre className="whitespace-pre-wrap rounded-xl bg-muted/50 p-4 font-sans text-xs leading-relaxed text-foreground">
          {negotiationText}
        </pre>
      </Card>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          href="/check"
          onClick={trackCta}
          className="rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground"
        >
          이 보증금 깡통전세 위험 10초 진단 →
        </Link>
        <Link
          href="/tools/hug-check"
          onClick={trackCta}
          className="rounded-md border px-4 py-2.5 font-semibold text-primary"
        >
          HUG 126% 보증보험 한도 확인
        </Link>
        <Link
          href="/tools/contract-day"
          onClick={trackCta}
          className="rounded-md border px-4 py-2.5 font-semibold text-primary"
        >
          계약 당일 체크시트
        </Link>
      </div>

      <RegistryAlertCta sourceTag="rent_convert" />
    </div>
  )
}
