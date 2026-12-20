import {
  CANDIDATES_KEY,
  decodeCandidates,
  encodeCandidates,
} from '@/lib/check-candidates'
import { candidateSummary } from '@/lib/candidate-summary'

/** 이 브라우저에 저장된 후보를 파일로 내려받는다. 후보가 없거나 손상됐으면 예외를 던진다. */
export function downloadCandidates(kind: 'summary' | 'backup'): void {
  const current = decodeCandidates(localStorage.getItem(CANDIDATES_KEY))
  if (!current.length) throw Error('저장한 후보가 없습니다.')
  const isBackup = kind === 'backup'
  const blob = new Blob(
    [isBackup ? encodeCandidates(current) : candidateSummary(current)],
    {
      type: isBackup
        ? 'application/json;charset=utf-8'
        : 'text/plain;charset=utf-8',
    },
  )
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = isBackup
    ? 'ipjuhae-candidates.json'
    : 'ipjuhae-contract-summary.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
