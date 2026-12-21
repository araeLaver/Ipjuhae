'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  parseRegistryText,
  type RegistryParseResult,
} from '@/lib/registry-parser'
import { manwon } from '@/lib/deposit-risk'
import {
  REGISTRY_FLAG_LABELS,
  diffRegistry,
  loadRegistryBaseline,
  saveRegistryBaseline,
  toRegistrySnapshot,
  type RegistryDiff,
  type StoredBaseline,
} from '@/lib/registry-diff'

interface RegistryQuickImportProps {
  onApplyMortgage: (mortgageMaxManwon: number) => void
  onFlagsDetected?: (result: RegistryParseResult) => void
}

const SAMPLE_REGISTRY_TEXT = [
  '【갑구】 3번 가압류 (채권자 ○○캐피탈, 청구금액 금 35,000,000원)',
  '【을구】 1번 근저당권설정 채권최고액 금 120,000,000원 근저당권자 ○○은행',
  '【을구】 2번 근저당권말소 채권최고액 금 40,000,000원 (말소됨)',
].join('\n')

export function RegistryQuickImport({
  onApplyMortgage,
  onFlagsDetected,
}: RegistryQuickImportProps) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'text' | 'image'>('text')
  const [rawText, setRawText] = useState('')
  const [parsed, setParsed] = useState<RegistryParseResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  // 등기부 재확인: 마지막 분석의 원문(텍스트 모드만), 실패 여부, 저장된 기준
  const [analyzedText, setAnalyzedText] = useState<string | undefined>(undefined)
  const [analysisFailed, setAnalysisFailed] = useState(false)
  const [baseline, setBaseline] = useState<StoredBaseline>({ snapshot: null, corrupted: false })
  const [showDiff, setShowDiff] = useState(false)
  const [baselineNotice, setBaselineNotice] = useState('')

  useEffect(() => {
    try {
      setBaseline(loadRegistryBaseline(window.localStorage))
    } catch {
      // 저장소를 쓸 수 없으면 기준이 없는 것으로 본다
    }
  }, [])

  const currentSnapshot = useMemo(
    () => (analysisFailed ? null : toRegistrySnapshot(parsed, analyzedText)),
    [analysisFailed, parsed, analyzedText],
  )
  const hasBaseline = baseline.snapshot !== null || baseline.corrupted
  const analyzed = parsed !== null || analysisFailed

  function startNewAnalysis(text: string | undefined, failed: boolean) {
    setAnalyzedText(text)
    setAnalysisFailed(failed)
    setShowDiff(false)
    setBaselineNotice('')
  }

  function handleSaveBaseline() {
    const snapshot = analysisFailed ? null : toRegistrySnapshot(parsed, analyzedText)
    if (!snapshot) return
    try {
      saveRegistryBaseline(window.localStorage, snapshot)
      setBaseline({ snapshot, corrupted: false })
      setShowDiff(false)
      setBaselineNotice('계약 전 기준으로 저장했습니다. 이 브라우저에만 저장됩니다.')
    } catch {
      setBaselineNotice('이 브라우저에 저장하지 못했습니다. 비공개 모드나 저장 공간을 확인해 주세요.')
    }
  }

  function handleParseText(sourceText = rawText) {
    setError('')
    const result = parseRegistryText(sourceText)
    startNewAnalysis(sourceText, false)
    setParsed(result)
    onFlagsDetected?.(result)
    if (result.mortgageMaxManwon > 0) {
      onApplyMortgage(result.mortgageMaxManwon)
    }
  }

  function handleTrySample() {
    setRawText(SAMPLE_REGISTRY_TEXT)
    handleParseText(SAMPLE_REGISTRY_TEXT)
  }

  async function handleImageUpload(file: File | undefined) {
    if (!file) return
    setError('')
    setBusy(true)
    // 새 사진을 분석하는 동안 이전 결과로 저장하거나 비교하지 않는다
    setShowDiff(false)
    setBaselineNotice('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/check/parse-registry', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.result) {
        startNewAnalysis(undefined, true)
        setError(
          data?.error ??
            '이미지를 분석하지 못했습니다. 텍스트 붙여넣기 탭을 이용해 주세요.'
        )
        return
      }
      const result = data.result as RegistryParseResult
      startNewAnalysis(undefined, false)
      setParsed(result)
      onFlagsDetected?.(result)
      if (result.mortgageMaxManwon > 0) {
        onApplyMortgage(result.mortgageMaxManwon)
      }
    } catch {
      startNewAnalysis(undefined, true)
      setError('네트워크 오류가 발생했습니다. 텍스트 붙여넣기는 서버 전송 없이 바로 동작합니다.')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section
      // 닫혀 있을 때는 한 줄 링크로만 둔다. 점선·색 박스가 입력 폼과 경쟁하지 않게 한다.
      className={open ? 'rounded-lg border p-4' : ''}
      aria-label="등기부등본 자동 채우기"
    >
      {open ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">등기부 자동 분석</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto px-2 py-1 text-xs"
            aria-expanded
            onClick={() => setOpen(false)}
          >
            접기
          </Button>
        </div>
      ) : (
        <div>
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 text-sm"
            aria-expanded={false}
            onClick={() => setOpen(true)}
          >
            등기부 자동 분석 열기
          </Button>
          <p className="mt-0.5 text-xs text-muted-foreground">
            등기부 텍스트나 사진을 넣으면 채권최고액과 위험 신호를 찾아 아래 칸을 채웁니다.
          </p>
        </div>
      )}

      {open ? (
        <div className="mt-4 space-y-3 border-t pt-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === 'text' ? 'default' : 'outline'}
              onClick={() => {
                setMode('text')
                setError('')
              }}
            >
              텍스트 붙여넣기 (서버 전송 없음)
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'image' ? 'default' : 'outline'}
              onClick={() => {
                setMode('image')
                setError('')
              }}
            >
              캡처 사진 AI 분석
            </Button>
          </div>

          {mode === 'text' ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                인터넷등기소 PDF나 화면의 갑구·을구 내용을 복사해 붙여넣으세요. 브라우저 안에서만
                계산되며 서버로 보내지 않습니다.
              </p>
              <Textarea
                aria-label="등기부등본 갑구·을구 텍스트"
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="예: 1 근저당권설정 채권최고액 금 180,000,000원 근저당권자 ○○은행"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!rawText.trim()}
                  onClick={() => handleParseText()}
                >
                  채권최고액·위험신호 추출하기
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleTrySample}
                >
                  예시 등기부로 체험해 보기
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                등기부등본 갑구·을구 캡처 사진(PNG/JPG/WEBP, 5MB 이하)을 올리면 AI가 채권최고액과
                위험 신호만 추출합니다. 이미지와 개인정보는 저장하지 않습니다.
              </p>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={busy}
                aria-label="등기부등본 캡처 이미지 선택"
                className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-semibold"
                onChange={(e) => void handleImageUpload(e.target.files?.[0])}
              />
              {busy ? (
                <p role="status" className="text-xs font-medium text-primary">
                  등기부등본 이미지를 분석하는 중입니다...
                </p>
              ) : null}
            </div>
          )}

          {error ? (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          ) : null}

          {parsed ? (
            <div className="space-y-2 rounded-md border bg-background p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">추출된 근저당 채권최고액 합계</span>
                <span className="font-bold text-primary tabular-nums">
                  {manwon(parsed.mortgageMaxManwon)}
                </span>
              </div>

              {parsed.flags.length > 0 ? (
                <div className="space-y-1.5 rounded-md border border-red-200 bg-red-50 p-2.5 text-red-800">
                  <p className="font-bold">
                    갑구·을구 위험 신호 {parsed.flags.length}건 감지됨
                  </p>
                  <ul className="space-y-1">
                    {parsed.flags.map((f) => (
                      <li key={f.code}>
                        <strong className="mr-1">[{f.label}]</strong>
                        {f.summary}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-emerald-700">
                  입력된 내용에서 신탁·압류·가압류·경매·임차권등기 키워드는 감지되지 않았습니다.
                </p>
              )}

              {parsed.notes.map((note, idx) => (
                <p key={idx} className="text-muted-foreground">
                  • {note}
                </p>
              ))}
            </div>
          ) : null}

          {analyzed || hasBaseline ? (
            <section
              aria-label="계약 전 기준과 비교"
              className="space-y-2 rounded-md border bg-background p-3 text-xs"
            >
              <p className="font-semibold">계약 전 기준과 비교</p>
              {baseline.snapshot ? (
                <p className="text-muted-foreground">
                  저장된 기준: {formatCheckedAt(baseline.snapshot.checkedAt)} 분석 · 채권최고액{' '}
                  {manwon(baseline.snapshot.mortgageMaxManwon)} · 위험 신호{' '}
                  {baseline.snapshot.flagCodes.length}건
                </p>
              ) : baseline.corrupted ? (
                <p className="text-muted-foreground">
                  저장된 기준을 읽지 못했습니다. 계약 전 등기부로 다시 저장해 주세요.
                </p>
              ) : (
                <p className="text-muted-foreground">
                  계약 전에 분석한 결과를 저장해 두면, 잔금일에 새로 뗀 등기부와 비교할 수 있습니다.
                </p>
              )}

              {analyzed && !currentSnapshot ? (
                <p className="text-amber-800">
                  이번 결과에서는 채권최고액이나 위험 신호를 읽지 못해 저장하거나 비교할 수 없습니다.
                </p>
              ) : null}

              {analyzed ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || !currentSnapshot}
                    onClick={handleSaveBaseline}
                  >
                    계약 전 기준으로 저장
                  </Button>
                  {hasBaseline ? (
                    <Button type="button" size="sm" disabled={busy} onClick={() => setShowDiff(true)}>
                      기준과 비교
                    </Button>
                  ) : null}
                </div>
              ) : (
                <p className="text-muted-foreground">
                  새 등기부를 분석하면 저장된 기준과 비교할 수 있습니다.
                </p>
              )}
              {analyzed && baseline.snapshot ? (
                <p className="text-muted-foreground">다시 저장하면 지금 기준을 덮어씁니다.</p>
              ) : null}

              {baselineNotice ? (
                <p role="status" className="font-medium text-primary">
                  {baselineNotice}
                </p>
              ) : null}

              {showDiff && !busy ? (
                <RegistryDiffResult
                  diff={diffRegistry(baseline.snapshot, currentSnapshot)}
                  baselineMissing={baseline.snapshot === null}
                />
              ) : null}

              <p className="rounded bg-muted/60 px-2 py-1.5 text-muted-foreground">
                원본 등기부를 꼭 직접 확인하세요. 이 비교는 입력하신 텍스트나 사진에서 읽은 값만
                봅니다. 등기부를 자동으로 조회하거나 지켜보지 않습니다.
              </p>
            </section>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function formatCheckedAt(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('ko-KR')
}

function flagNames(codes: Array<keyof typeof REGISTRY_FLAG_LABELS>): string {
  return codes.map((code) => REGISTRY_FLAG_LABELS[code]).join(', ')
}

/**
 * 비교 결과 표시.
 * - 비교할 수 없으면 "비교할 수 없음"
 * - 달라진 게 없어도 "안전하다"고 하지 않는다
 */
function RegistryDiffResult({
  diff,
  baselineMissing,
}: {
  diff: RegistryDiff
  baselineMissing: boolean
}) {
  if (!diff.comparable) {
    return (
      <div role="status" className="space-y-1 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-amber-900">
        <p className="font-bold">비교할 수 없음</p>
        <p>
          {baselineMissing
            ? '저장된 기준을 읽지 못했습니다. 계약 전 등기부로 기준을 다시 저장해 주세요.'
            : '이번 분석에서 채권최고액이나 위험 신호를 읽지 못했습니다. 다시 분석하거나 원본을 직접 대조해 주세요.'}
        </p>
      </div>
    )
  }

  if (!diff.hasChanges) {
    return (
      <div role="status" className="rounded-md border p-2.5">
        <p className="font-bold">입력하신 두 등기부에서 달라진 항목을 찾지 못했습니다.</p>
      </div>
    )
  }

  const before = manwon(diff.mortgageBeforeManwon)
  const after = manwon(diff.mortgageAfterManwon)
  const delta = manwon(diff.mortgageDeltaManwon)

  return (
    <div role="status" className="space-y-1.5 rounded-md border border-red-200 bg-red-50 p-2.5 text-red-900">
      <p className="font-bold">기준과 달라진 항목이 있습니다</p>
      <ul className="list-disc space-y-1 pl-4">
        {diff.mortgageChange === 'increased' ? (
          <li>
            채권최고액 합계가 {delta} 늘었습니다 ({before} → {after}).
          </li>
        ) : null}
        {diff.mortgageChange === 'decreased' ? (
          <li>
            채권최고액 합계가 {delta} 줄었습니다 ({before} → {after}).
          </li>
        ) : null}
        {diff.mortgageChange === 'cleared' ? (
          <li>
            이번 등기부에서 채권최고액을 찾지 못했습니다 ({before} → 0원). 근저당이 말소됐을 수도
            있지만 분석이 놓쳤을 수도 있습니다. 을구의 말소 기재를 원본에서 꼭 확인하세요.
          </li>
        ) : null}
        {diff.addedFlags.length > 0 ? (
          <li>새로 보이는 위험 신호: {flagNames(diff.addedFlags)}</li>
        ) : null}
        {diff.removedFlags.length > 0 ? (
          <li>기준에 있었지만 이번에 보이지 않는 위험 신호: {flagNames(diff.removedFlags)}</li>
        ) : null}
      </ul>
      <p>달라진 부분은 원본 등기부에서 접수 날짜와 말소 여부를 직접 확인하세요.</p>
    </div>
  )
}
