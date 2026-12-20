'use client'

import { useMemo, useState } from 'react'
import { Check, Copy, Scale, ShieldAlert, CheckCircle2, HelpCircle } from 'lucide-react'
import {
  buildMoveOutMessage,
  evaluateMoveOutDispute,
  MOVE_OUT_CATEGORY_LABELS,
  MOVE_OUT_ITEMS,
  type MoveOutCategory,
  type MoveOutMessageKind,
  type ResponsibilityVerdict,
} from '@/lib/move-out'
import { AskCommunityCta } from '@/components/tools/ask-community-cta'
import { useToolTracking } from '@/hooks/use-tool-tracking'

const VERDICT_BADGE: Record<
  ResponsibilityVerdict,
  { label: string; className: string }
> = {
  landlord: {
    label: '임대인 부담 원칙',
    className: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  tenant_depreciated: {
    label: '임차인 분담 (감가상각)',
    className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
  check_special_term: {
    label: '특약·증빙 확인 필수',
    className: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
}

const CATEGORIES: MoveOutCategory[] = ['wallpaper', 'floor', 'facility', 'cleaning']

export function MoveOutCalculator() {
  const [selectedIds, setSelectedIds] = useState<string[]>([
    'wallpaper_sun_fade',
    'furniture_floor_dent',
    'cleaning_fee_no_clause',
  ])
  const [yearsLived, setYearsLived] = useState('2')
  const [claimManwon, setClaimManwon] = useState('50')
  const [msgKind, setMsgKind] = useState<MoveOutMessageKind>('reject_normal_wear')
  const [copied, setCopied] = useState(false)
  const { markUsed, trackCta } = useToolTracking('move_out', selectedIds.length > 0)

  const toggleItem = (id: string) => {
    markUsed()
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const assessment = useMemo(
    () =>
      evaluateMoveOutDispute(
        selectedIds,
        Number(yearsLived) || 0,
        Number(claimManwon) || 0
      ),
    [selectedIds, yearsLived, claimManwon]
  )

  const draftMessage = useMemo(
    () => buildMoveOutMessage(msgKind, assessment),
    [msgKind, assessment]
  )

  const handleCopy = async () => {
    markUsed()
    try {
      await navigator.clipboard.writeText(draftMessage)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-3">
        <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
          이사 퇴실 분쟁 필독 · 가입 없이 무료
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
          퇴실 원상복구 분쟁 판정기 · 수리비 감가상각 계산기
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
          벽지 변색·장판 눌림·결로 곰팡이·퇴실 청소비·장기수선충당금까지 — 해당하는 항목만 체크하면 임대인/임차인 부담 기준과 거주 연수 감가상각 참고 금액, 정중한 대응 카톡 초안을 바로 만들어 드립니다.
        </p>
      </header>

      {/* Basic Inputs */}
      <section
        onChange={markUsed}
        className="grid gap-4 sm:grid-cols-2 rounded-2xl border bg-card p-5"
      >
        <label className="space-y-1.5 text-xs font-semibold">
          <span>거주 기간 (년) — 감가상각(잔존가치) 계산 기준</span>
          <input
            type="number"
            min={0}
            max={20}
            step={0.5}
            value={yearsLived}
            onChange={(e) => setYearsLived(e.target.value)}
            className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
          />
        </label>
        <label className="space-y-1.5 text-xs font-semibold">
          <span>집주인 요구 수리·청소비 (만 원, 선택)</span>
          <input
            type="number"
            min={0}
            value={claimManwon}
            onChange={(e) => setClaimManwon(e.target.value)}
            className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm tabular-nums"
          />
        </label>
      </section>

      {/* 15-Item Selector */}
      <section className="space-y-5">
        <h2 className="text-base font-bold">
          1. 퇴실 시 문제가 된 항목을 모두 선택하세요 ({selectedIds.length}개 선택됨)
        </h2>

        {CATEGORIES.map((cat) => {
          const items = MOVE_OUT_ITEMS.filter((i) => i.category === cat)
          return (
            <div key={cat} className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {MOVE_OUT_CATEGORY_LABELS[cat]}
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {items.map((item) => {
                  const checked = selectedIds.includes(item.id)
                  const badge = VERDICT_BADGE[item.verdict]
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      className={`text-left rounded-xl border p-4 transition-colors space-y-1.5 ${
                        checked
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'bg-card hover:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-bold leading-snug">{item.title}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {item.summary}
                      </p>
                      <p className="text-[11px] text-muted-foreground/80">
                        기준: {item.legalBasis}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </section>

      {/* Verdict Summary */}
      <section className="rounded-2xl border-2 border-primary/30 bg-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-extrabold">2. 선택 항목 분쟁 판정 요약</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border bg-emerald-500/10 p-4 space-y-1">
            <p className="flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" /> 임대인 부담 원칙
            </p>
            <p className="text-2xl font-extrabold tabular-nums">
              {assessment.landlordCount}건
            </p>
            <p className="text-[11px] text-muted-foreground">자연 노후·통상손모·수선 의무</p>
          </div>
          <div className="rounded-xl border bg-amber-500/10 p-4 space-y-1">
            <p className="flex items-center gap-1 text-xs font-bold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" /> 임차인 감가상각 분담
            </p>
            <p className="text-2xl font-extrabold tabular-nums">
              {assessment.tenantDepreciatedCount}건
            </p>
            <p className="text-[11px] text-muted-foreground">신품 전액 X · 잔존가치 참고</p>
          </div>
          <div className="rounded-xl border bg-blue-500/10 p-4 space-y-1">
            <p className="flex items-center gap-1 text-xs font-bold text-blue-700 dark:text-blue-300">
              <HelpCircle className="h-3.5 w-3.5" /> 특약·영수증 확인
            </p>
            <p className="text-2xl font-extrabold tabular-nums">
              {assessment.checkSpecialTermCount}건
            </p>
            <p className="text-[11px] text-muted-foreground">계약서 명시 여부·실비 확인</p>
          </div>
        </div>

        {assessment.landlordClaimManwon > 0 && assessment.selectedItems.length > 0 && (
          <div className="rounded-xl border bg-muted/40 p-4 text-xs sm:text-sm space-y-1">
            <p className="font-bold">
              거주 {assessment.yearsLived}년 기준 참고 분담 비율: 약{' '}
              <span className="text-primary">{assessment.depreciatedSharePct}%</span> (참고
              금액 약 {assessment.estimatedFairShareManwon.toLocaleString('ko-KR')}만 원)
            </p>
            <p className="text-muted-foreground">
              집주인 요구액({assessment.landlordClaimManwon.toLocaleString('ko-KR')}만 원)
              대비 최대 약{' '}
              <strong className="text-foreground">
                {assessment.potentialSavingManwon.toLocaleString('ko-KR')}만 원
              </strong>
              의 과다 청구를 협의·조정해 볼 근거가 있습니다. (실제 수리 견적서·영수증을 꼭 요청하세요.)
            </p>
          </div>
        )}
      </section>

      {/* Message Generator */}
      <section className="rounded-2xl border bg-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">3. 집주인 대응 카톡·문자 초안</h2>
            <p className="text-xs text-muted-foreground">
              감정적 다툼 대신 분쟁조정 기준과 영수증 요청으로 깔끔하게 협의하세요.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['reject_normal_wear', '통상손모 공제 거절'],
                ['propose_depreciation', '감가상각 분담 제안'],
                ['request_deposit', '보증금 반환 요청'],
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
          {copied ? '복사되었습니다!' : '대응 카톡 초안 복사하기'}
        </button>
      </section>

      <AskCommunityCta
        toolKey="move-out"
        onAction={trackCta}
        heading="퇴실 수리비나 청소비 공제가 정당한지 헷갈리나요?"
        description="사진·주소 없이 상황만 익명으로 올리고 다른 세입자·집주인 의견을 들어보세요."
      />

      <p className="text-xs text-muted-foreground leading-relaxed">
        ※ 안내: 본 판정 결과는 일반적인 주택임대차분쟁조정 사례와 내용연수 감가상각 참고 기준을 정리한 정보이며, 계약서 특약과 실제 파손 정도에 따라 조정·법원 판단이 달라질 수 있습니다.
      </p>
    </div>
  )
}
