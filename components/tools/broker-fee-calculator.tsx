'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Receipt, Wallet } from 'lucide-react'
import {
  calculateBrokerFee,
  calculateRentTaxCredit,
  type PropertyDealType,
  type TaxRegime,
} from '@/lib/broker-fee'
import { AskCommunityCta } from '@/components/tools/ask-community-cta'
import { useToolTracking } from '@/hooks/use-tool-tracking'

export function BrokerFeeCalculator() {
  const [dealType, setDealType] = useState<PropertyDealType>('house_lease')
  const [depositOrPrice, setDepositOrPrice] = useState('20000')
  const [monthlyRent, setMonthlyRent] = useState('60')
  const [taxRegime, setTaxRegime] = useState<TaxRegime>('general_vat_10')
  const [quotedFee, setQuotedFee] = useState('')
  const [annualSalary, setAnnualSalary] = useState('4800')

  const fee = useMemo(
    () =>
      calculateBrokerFee({
        dealType,
        depositOrPriceManwon: Number(depositOrPrice) || 0,
        monthlyRentManwon: Number(monthlyRent) || 0,
        taxRegime,
        quotedFeeManwon: quotedFee ? Number(quotedFee) : undefined,
      }),
    [dealType, depositOrPrice, monthlyRent, taxRegime, quotedFee]
  )

  const taxCredit = useMemo(
    () =>
      calculateRentTaxCredit(
        dealType === 'house_sale' ? 0 : Number(monthlyRent) || 0,
        Number(annualSalary) || 0
      ),
    [dealType, monthlyRent, annualSalary]
  )

  const { markUsed, trackCta } = useToolTracking('broker_fee', fee.transactionAmountManwon > 0)

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-3">
        <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
          가입 없이 무료 · 5천만 미만 ×70 예외 자동 반영
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          부동산 복비(중개보수) 상한 · 월세 연말정산 환급 계산기
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
          전세·월세·매매·주거용 오피스텔의 법정 중개보수 상한액과 부가세를 3초 만에 계산하고, 중개사가 요구한 금액이 상한을 넘는지 바로 확인하세요.
        </p>
      </header>

      {/* Deal Type Tabs */}
      <section onChange={markUsed} className="rounded-2xl border bg-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['house_lease', '주택 전·월세'],
              ['officetel_lease', '주거용 오피스텔 임대차 (85㎡ 이하)'],
              ['house_sale', '주택 매매'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setDealType(k)
                markUsed()
              }}
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold border transition-colors ${
                dealType === k
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background hover:bg-muted'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-xs font-semibold">
            <span>{dealType === 'house_sale' ? '매매가 (만 원)' : '보증금 (만 원)'}</span>
            <input
              type="number"
              min={0}
              value={depositOrPrice}
              onChange={(e) => setDepositOrPrice(e.target.value)}
              className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
            />
          </label>

          {dealType !== 'house_sale' && (
            <label className="space-y-1.5 text-xs font-semibold">
              <span>월세 (만 원 · 전세면 0)</span>
              <input
                type="number"
                min={0}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
                className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
              />
            </label>
          )}

          <label className="space-y-1.5 text-xs font-semibold">
            <span>중개사무소 과세 유형</span>
            <select
              value={taxRegime}
              onChange={(e) => setTaxRegime(e.target.value as TaxRegime)}
              className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm"
            >
              <option value="general_vat_10">일반과세자 (부가세 10% 별도)</option>
              <option value="simplified_no_vat">간이과세자 (부가세 0% 기준)</option>
            </select>
          </label>

          <label className="space-y-1.5 text-xs font-semibold">
            <span>중개사 요구 복비 비교 (만 원, 선택)</span>
            <input
              type="number"
              min={0}
              placeholder="예: 90"
              value={quotedFee}
              onChange={(e) => setQuotedFee(e.target.value)}
              className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Broker Fee Result */}
      <section className="rounded-2xl border-2 border-primary/30 bg-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-extrabold">법정 중개보수 상한 계산 결과</h2>
          </div>
          {fee.appliedLowRentRule70 && (
            <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              5천만 원 미만 ×70 경감 공식 적용됨
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border bg-muted/30 p-4 space-y-1">
            <p className="text-xs text-muted-foreground">환산 거래금액 / 상한요율</p>
            <p className="text-base font-extrabold tabular-nums">
              {fee.transactionAmountManwon.toLocaleString('ko-KR')}만 원 · {fee.maxRatePct}%
            </p>
            {fee.capLimitManwon !== null && (
              <p className="text-[11px] text-primary">구간 상한 한도 {fee.capLimitManwon}만 원 적용</p>
            )}
          </div>

          <div className="rounded-xl border bg-muted/30 p-4 space-y-1">
            <p className="text-xs text-muted-foreground">중개보수 + 부가세</p>
            <p className="text-base font-extrabold tabular-nums">
              {fee.maxFeeBeforeVatManwon.toLocaleString('ko-KR')}만 원 + 부가세{' '}
              {fee.vatManwon.toLocaleString('ko-KR')}만 원
            </p>
          </div>

          <div className="rounded-xl border-2 border-primary bg-primary/5 p-4 space-y-1">
            <p className="text-xs font-bold text-primary">최대 지급 상한 (부가세 포함)</p>
            <p className="text-2xl font-extrabold tabular-nums text-primary">
              {fee.totalMaxFeeManwon.toLocaleString('ko-KR')}만 원
            </p>
            <p className="text-[11px] text-muted-foreground">법정 상한 이내에서 협의 가능</p>
          </div>
        </div>

        {fee.quotedComparison && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-4 text-xs sm:text-sm ${
              fee.quotedComparison.isOverCap
                ? 'border-rose-500/40 bg-rose-50/70 dark:bg-rose-950/25'
                : 'border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/25'
            }`}
          >
            {fee.quotedComparison.isOverCap ? (
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
            )}
            <div>
              {fee.quotedComparison.isOverCap ? (
                <p className="font-bold text-rose-700 dark:text-rose-300">
                  요구 금액({fee.quotedComparison.quotedFeeManwon.toLocaleString('ko-KR')}만 원)이
                  법정 상한을 약 {fee.quotedComparison.excessManwon.toLocaleString('ko-KR')}만 원
                  초과합니다. 중개보수 요율표와 현금영수증 발급을 꼭 확인하세요.
                </p>
              ) : (
                <p className="font-bold text-emerald-700 dark:text-emerald-300">
                  요구 금액({fee.quotedComparison.quotedFeeManwon.toLocaleString('ko-KR')}만 원)은
                  법정 상한 이내입니다. 현금영수증을 발급받으면 연말정산 소득공제에 활용할 수 있습니다.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Bonus: Monthly Rent Year-End Tax Credit */}
      {dealType !== 'house_sale' && (
        <section onChange={markUsed} className="rounded-2xl border bg-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold">보너스 · 월세 연말정산 예상 환급액</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 items-end">
            <label className="space-y-1.5 text-xs font-semibold">
              <span>본인 총급여 (연봉, 만 원)</span>
              <input
                type="number"
                min={0}
                value={annualSalary}
                onChange={(e) => setAnnualSalary(e.target.value)}
                className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <div className="rounded-xl border bg-emerald-50/70 dark:bg-emerald-950/25 p-4">
              <p className="text-xs text-muted-foreground">예상 연간 세액공제 환급액</p>
              <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {taxCredit.eligible
                  ? `연 최대 ${taxCredit.estimatedRefundManwon.toLocaleString('ko-KR')}만 원 (${taxCredit.creditRatePct}%)`
                  : '대상 외 / 월세 입력 필요'}
              </p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{taxCredit.note}</p>
        </section>
      )}

      <AskCommunityCta
        toolKey="broker-fee"
        onAction={trackCta}
        heading="복비 영수증·부가세나 계약 조건이 애매하신가요?"
        description="중개보수 협의나 현금영수증 관련 궁금한 점을 익명으로 물어보세요."
      />

      <p className="text-xs text-muted-foreground leading-relaxed">
        ※ 안내: 중개보수 상한요율은 수도권 표준 조례 기준이며 일부 지자체·비주거용 오피스텔(0.9% 이내 협의)은 요율이 다를 수 있습니다. 계약 전 중개사무소 벽면의 중개보수 요율표를 확인하세요.
      </p>
    </div>
  )
}
