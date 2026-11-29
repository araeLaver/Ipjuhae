'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

type DemoStage = 'S1' | 'S3'
type RecipientRole = 'landlord' | 'broker'
type CardStatus = 'NOT_ISSUED' | 'ISSUED' | 'REVOKED'
type TxStatus = 'NEGOTIATING' | 'PENDING_SIGN_S3' | 'REVERTED_TO_S2'

interface AuditEntry {
  id: number
  time: string
  action: string
  result: 'ALLOWED' | 'BLOCKED' | 'AUTO_ROLLBACK'
  detail: string
}

const DATA_SCORE_BARS = [
  { label: '출처 명확성', pct: 92 },
  { label: '자료 완전성', pct: 88 },
  { label: '자료 최신성', pct: 95 },
  { label: '교차 일치성', pct: 90 },
  { label: '검증 가능성', pct: 90 },
]

const STAGE_DISCLOSURE: Record<
  DemoStage,
  {
    label: string
    cost: number
    hiddenOriginals: string[]
    disclosedMinimal: Array<{ field: string; rep: string; value: string }>
  }
> = {
  S1: {
    label: 'S1 탐색 · 초기 문의 단계',
    cost: 2,
    hiddenOriginals: ['주민등록번호·주소 원문', '정확한 연봉 원천징수액', '근무처 상세 부서·연락처'],
    disclosedMinimal: [
      { field: '본인·재직 확인', rep: '참/거짓값 (비용 1)', value: '확인됨 (TRUE)' },
      { field: '소득 기준 충족', rep: '참/거짓값 (비용 1)', value: '기준 충족 (TRUE)' },
    ],
  },
  S3: {
    label: 'S3 계약 직전 · 체결 대기 단계',
    cost: 5,
    hiddenOriginals: ['주민등록번호 뒷자리 원문', '세부 급여명세서 PDF 원본', '계좌번호·거래내역'],
    disclosedMinimal: [
      { field: '본인·재직 확인', rep: '참/거짓값 (비용 1)', value: '확인됨 (TRUE)' },
      { field: '소득 구간', rep: '구간값 (비용 3)', value: '보증금 대비 안전 구간 (상위 20%)' },
      { field: '등기부 권리 일치', rep: '참/거짓값 (비용 1)', value: '선순위 안전 (TRUE)' },
    ],
  },
}

function nowStamp(): string {
  return new Date().toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function PatentTrustCardDemo() {
  const [stage, setStage] = useState<DemoStage>('S3')
  const [recipient, setRecipient] = useState<RecipientRole>('landlord')
  const [cardStatus, setCardStatus] = useState<CardStatus>('NOT_ISSUED')
  const [accessEpoch, setAccessEpoch] = useState(1)
  const [tokenEpoch, setTokenEpoch] = useState(1)
  const [contentKeyStatus, setContentKeyStatus] = useState<'ACTIVE' | 'DESTROYED'>('ACTIVE')
  const [barrierStatus, setBarrierStatus] = useState<'IDLE' | 'COMPLETED'>('IDLE')
  const [factEpoch, setFactEpoch] = useState(0)
  const [pinnedFactEpoch, setPinnedFactEpoch] = useState(0)
  const [txStatus, setTxStatus] = useState<TxStatus>('NEGOTIATING')
  const [viewerBanner, setViewerBanner] = useState<{
    ok: boolean
    title: string
    detail: string
  } | null>(null)
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([
    {
      id: 1,
      time: '초기화',
      action: 'DATA SCORE 산출 (평가점수와 분리)',
      result: 'ALLOWED',
      detail: '유효 사실노드 5건 · 자료 품질점수 91/100 (invalidation_epoch = 0)',
    },
  ])

  const stageSpec = STAGE_DISCLOSURE[stage]

  function pushAudit(action: string, result: AuditEntry['result'], detail: string) {
    setAuditLogs((prev) => [{ id: prev.length + 1, time: nowStamp(), action, result, detail }, ...prev])
  }

  function handleIssueCard() {
    const nextEpoch = cardStatus === 'NOT_ISSUED' ? 1 : accessEpoch + 1
    setCardStatus('ISSUED')
    setAccessEpoch(nextEpoch)
    setTokenEpoch(nextEpoch)
    setContentKeyStatus('ACTIVE')
    setBarrierStatus('IDLE')
    setPinnedFactEpoch(factEpoch)
    setTxStatus(stage === 'S3' ? 'PENDING_SIGN_S3' : 'NEGOTIATING')
    setViewerBanner(null)
    pushAudit(
      `Trust Card 발급 (${stage}, ${recipient === 'landlord' ? '임대인' : '공인중개사'})`,
      'ALLOWED',
      `최소 공개비용 ${stageSpec.cost}점 · AES-256-GCM 콘텐츠키 생성 · access_epoch=${nextEpoch}${
        stage === 'S3' ? ` · 계약조건 고정(pinned_epoch=${factEpoch})` : ''
      }`
    )
  }

  function handleRecipientView() {
    if (cardStatus !== 'ISSUED' || contentKeyStatus !== 'ACTIVE' || tokenEpoch !== accessEpoch) {
      setViewerBanner({
        ok: false,
        title: '403 접근 차단 — 회수되었거나 만료된 검증카드입니다',
        detail: `요청 토큰 access_epoch=${tokenEpoch} ≠ 서버 access_epoch=${accessEpoch} · 콘텐츠키 상태=${contentKeyStatus}`,
      })
      pushAudit(
        '상대방 Trust Card 열람 시도',
        'BLOCKED',
        `기존 링크 차단 (access_epoch 불일치 · content_key=${contentKeyStatus})`
      )
      return
    }
    setViewerBanner({
      ok: true,
      title: '200 열람 허용 — 원본 없이 최소 사실만 복호화 제공',
      detail: `수신자=${recipient === 'landlord' ? '임대인' : '공인중개사'} · access_epoch=${accessEpoch} 일치 · 열람 기록 자동 저장`,
    })
    pushAudit(
      '상대방 Trust Card 열람',
      'ALLOWED',
      `서명·수신자·목적·access_epoch=${accessEpoch} 전부 일치 → 최소 사실 ${stageSpec.disclosedMinimal.length}건 제공`
    )
  }

  function handleInstantRevoke() {
    if (cardStatus !== 'ISSUED') return
    const nextEpoch = accessEpoch + 1
    setCardStatus('REVOKED')
    setAccessEpoch(nextEpoch)
    setContentKeyStatus('DESTROYED')
    setBarrierStatus('COMPLETED')
    setViewerBanner({
      ok: false,
      title: '즉시 회수 완료 — 회수 장벽(Revocation Barrier) 통과',
      detail: `서버 access_epoch=${nextEpoch} 증가 · AES 콘텐츠키 DESTROYED 전이 → 기존 공유 링크 즉시 무효화`,
    })
    pushAudit(
      'Trust Card 즉시 회수 (청구항 1g · 2)',
      'BLOCKED',
      `access_epoch ${accessEpoch}→${nextEpoch} 증가 · 콘텐츠키 폐기 · 회수 장벽 COMPLETED`
    )
  }

  function handleSimulateMortgageChange() {
    const nextFactEpoch = factEpoch + 1
    const nextAccessEpoch = accessEpoch + 1
    setFactEpoch(nextFactEpoch)
    setCardStatus('REVOKED')
    setAccessEpoch(nextAccessEpoch)
    setContentKeyStatus('DESTROYED')
    setBarrierStatus('COMPLETED')
    if (txStatus === 'PENDING_SIGN_S3') {
      setTxStatus('REVERTED_TO_S2')
    }
    setViewerBanner({
      ok: false,
      title: '근저당 변동 감지 → 공개카드 우선 회수 + 계약대기(S3)→조건협상(S2) 자동 롤백',
      detail: `사실노드 invalidation_epoch ${factEpoch}→${nextFactEpoch} 증가 · 고정 세대값(${pinnedFactEpoch})과 불일치하여 전자서명 전이 차단`,
    })
    pushAudit(
      '등기부 근저당 변동 감지 → 역인접 BFS + 회수 장벽 + 자동 롤백 (청구항 1e~i)',
      'AUTO_ROLLBACK',
      `invalidation_epoch=${nextFactEpoch} · 공개카드 우선 회수(epoch=${nextAccessEpoch}) 후 위상정렬 재계산 · S3→S2 롤백 통지`
    )
  }

  function handleReset() {
    setStage('S3')
    setRecipient('landlord')
    setCardStatus('NOT_ISSUED')
    setAccessEpoch(1)
    setTokenEpoch(1)
    setContentKeyStatus('ACTIVE')
    setBarrierStatus('IDLE')
    setFactEpoch(0)
    setPinnedFactEpoch(0)
    setTxStatus('NEGOTIATING')
    setViewerBanner(null)
    setAuditLogs([
      {
        id: 1,
        time: nowStamp(),
        action: '시뮬레이터 초기화',
        result: 'ALLOWED',
        detail: '유효 사실노드 5건 · DATA SCORE 91/100',
      },
    ])
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
        체험용 인터랙티브 시뮬레이터입니다. 운영 API를 호출하지 않으며 가상 예시 데이터로 특허
        명세서 V2(청구항 1~8)의 동작을 10초 만에 직접 체험할 수 있습니다.
      </div>

      <header className="rounded-3xl bg-[#18342E] p-6 text-[#FBF6EF] shadow-lg sm:p-8">
        <p className="text-xs font-bold tracking-[0.2em] text-[#F4977B]">
          PATENT V2 LIVE SIMULATOR · 가출원 10-2026-0126389
        </p>
        <h1 className="mt-2 text-balance text-2xl font-bold leading-snug text-white sm:text-4xl">
          원본 서류 없이 Trust Card로 공유하고,
          <br className="hidden sm:inline" /> 권리 변동 시 즉시 회수 · 자동 롤백
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#D9E6E0]">
          로그인 없이 아래 3단계를 순서대로 눌러 보세요. 입주해 특허 엔진이 개인정보 과다 노출과
          계약 직전 깡통전세 경쟁상태를 어떻게 구조적으로 차단하는지 바로 확인할 수 있습니다.
        </p>
      </header>

      {/* Step 1: DATA SCORE */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-primary">STEP 1 · DATA SCORE (자료 품질점수 분리)</p>
            <h2 className="mt-1 text-lg font-bold">
              사람 평가가 아닌 &ldquo;제출 자료의 준비도&rdquo;를 먼저 측정합니다
            </h2>
          </div>
          <div className="rounded-2xl bg-primary/10 px-4 py-2 text-right">
            <span className="text-2xl font-extrabold text-primary">91</span>
            <span className="text-xs text-muted-foreground"> / 100</span>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-5">
          {DATA_SCORE_BARS.map((bar) => (
            <div key={bar.label} className="rounded-lg bg-muted/50 p-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>{bar.label}</span>
                <span className="text-primary">{bar.pct}%</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${bar.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Step 2: Issue Minimum-Disclosure Trust Card */}
      <Card className="space-y-4 p-5 sm:p-6">
        <div>
          <p className="text-xs font-bold text-primary">
            STEP 2 · 거래단계별 최소공개 Trust Card 발급 (청구항 1c · 3)
          </p>
          <h2 className="mt-1 text-lg font-bold">
            거래단계와 수신자를 고르면 최소 공개비용 조합만 암호화합니다
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">거래단계 선택</p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={stage === 'S1' ? 'default' : 'outline'}
                onClick={() => setStage('S1')}
              >
                S1 초기 탐색 (비용 2)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={stage === 'S3' ? 'default' : 'outline'}
                onClick={() => setStage('S3')}
              >
                S3 계약 직전 (비용 5)
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">수신자 역할</p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={recipient === 'landlord' ? 'default' : 'outline'}
                onClick={() => setRecipient('landlord')}
              >
                임대인(집주인)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={recipient === 'broker' ? 'default' : 'outline'}
                onClick={() => setRecipient('broker')}
              >
                공인중개사
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-dashed border-muted-foreground/30 bg-muted/30 p-4">
            <p className="text-xs font-bold text-muted-foreground">🔒 숨겨지는 민감 원본 서류</p>
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              {stageSpec.hiddenOriginals.map((item) => (
                <li key={item}>• {item} (전송 차단)</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-xs font-bold text-emerald-900">
              ✓ 선택된 최소충분 사실집합 ({stageSpec.label})
            </p>
            <ul className="mt-2 space-y-1.5 text-xs text-emerald-950">
              {stageSpec.disclosedMinimal.map((item) => (
                <li key={item.field} className="flex justify-between gap-2">
                  <span>
                    <strong>{item.field}</strong> ({item.rep})
                  </span>
                  <span className="font-bold">{item.value}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={handleIssueCard}>
            {cardStatus === 'ISSUED' ? '새 Trust Card 재발급' : '최소공개 Trust Card 발급하기'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={cardStatus === 'NOT_ISSUED'}
            onClick={handleRecipientView}
          >
            상대방 시점으로 카드 열람 테스트
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
            초기화
          </Button>
        </div>

        {viewerBanner ? (
          <div
            role="status"
            className={`rounded-xl border p-4 text-xs leading-relaxed ${
              viewerBanner.ok
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-red-300 bg-red-50 text-red-900'
            }`}
          >
            <p className="font-bold">{viewerBanner.title}</p>
            <p className="mt-1">{viewerBanner.detail}</p>
          </div>
        ) : null}
      </Card>

      {/* Step 3: Revocation Barrier & Atomic Rollback */}
      <Card className="space-y-4 border-red-200/80 p-5 sm:p-6">
        <div>
          <p className="text-xs font-bold text-red-700">
            STEP 3 · 회수 장벽(Revocation Barrier) & 계약 자동 롤백 (청구항 1e~i · 2)
          </p>
          <h2 className="mt-1 text-lg font-bold">
            카드를 회수하거나 계약 직전 근저당이 늘어나면 어떤 일이 벌어지나요?
          </h2>
        </div>

        <div className="grid gap-3 rounded-xl bg-muted/50 p-4 text-xs sm:grid-cols-4">
          <div>
            <p className="text-muted-foreground">카드 상태</p>
            <p className="mt-1 font-bold">
              {cardStatus === 'ISSUED'
                ? '활성 (ISSUED)'
                : cardStatus === 'REVOKED'
                  ? '회수됨 (REVOKED)'
                  : '미발급'}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">접근 세대 / 콘텐츠키</p>
            <p className="mt-1 font-mono font-bold">
              epoch={accessEpoch} · {contentKeyStatus}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">회수 장벽 (Barrier)</p>
            <p className="mt-1 font-bold">{barrierStatus}</p>
          </div>
          <div>
            <p className="text-muted-foreground">거래 상태</p>
            <p className="mt-1 font-bold">
              {txStatus === 'PENDING_SIGN_S3'
                ? '계약체결 대기 (S3 고정)'
                : txStatus === 'REVERTED_TO_S2'
                  ? '조건협상 자동 롤백 (S2)'
                  : '조건 협상 (S2)'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="destructive"
            disabled={cardStatus !== 'ISSUED'}
            onClick={handleInstantRevoke}
          >
            Trust Card 즉시 회수 (접근 차단)
          </Button>
          <Button
            type="button"
            variant="outline"
            className="border-red-300 text-red-700 hover:bg-red-50"
            disabled={cardStatus !== 'ISSUED'}
            onClick={handleSimulateMortgageChange}
          >
            계약 직전 근저당 추가(권리변동) 시뮬레이션
          </Button>
        </div>

        <div className="border-t pt-4">
          <p className="text-xs font-bold text-muted-foreground">실시간 특허 엔진 감사 타임라인</p>
          <ul className="mt-2 space-y-2">
            {auditLogs.slice(0, 6).map((log) => (
              <li
                key={log.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-foreground">{log.action}</p>
                  <p className="mt-0.5 text-muted-foreground">{log.detail}</p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    log.result === 'ALLOWED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-800'
                  }`}
                >
                  {log.result} · {log.time}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          href="/check"
          className="rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground"
        >
          내 집 보증금 10초 안전 진단하기 →
        </Link>
        <Link
          href="/trust-center"
          className="rounded-md border px-4 py-2.5 font-semibold text-primary"
        >
          실제 내 신뢰센터로 이동 (로그인)
        </Link>
      </div>
    </div>
  )
}
