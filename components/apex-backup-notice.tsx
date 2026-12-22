'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CANDIDATES_KEY, decodeCandidates } from '@/lib/check-candidates'
import { downloadCandidates } from '@/lib/candidate-download'
import { QUESTION_KEY, readQuestions } from '@/lib/community-follow-up'
import { CONTRACT_DAY_KEY } from '@/lib/contract-day'
import { decodeRegistrySnapshot, REGISTRY_BASELINE_KEY } from '@/lib/registry-diff'

const APEX_HOST = 'ipjuhae.com'
const RESTORE_URL = 'https://www.ipjuhae.com/check#candidates'

interface SavedRecords {
  candidates: boolean
  others: boolean
}

function readSavedRecords(): SavedRecords {
  const has = (read: () => boolean) => {
    try {
      return read()
    } catch {
      return false
    }
  }
  return {
    candidates: has(
      () => decodeCandidates(localStorage.getItem(CANDIDATES_KEY)).length > 0,
    ),
    others:
      has(() => readQuestions(localStorage.getItem(QUESTION_KEY)).length > 0) ||
      has(() => {
        const ids = JSON.parse(localStorage.getItem(CONTRACT_DAY_KEY) ?? '[]')
        return Array.isArray(ids) && ids.length > 0
      }) ||
      has(
        () => decodeRegistrySnapshot(localStorage.getItem(REGISTRY_BASELINE_KEY)) !== null,
      ),
  }
}

/**
 * 주소를 www로 통일하기 전에 띄우는 안내.
 *
 * 브라우저 저장소는 주소별로 나뉜다. `ipjuhae.com`에서 저장한 기록은
 * `www.ipjuhae.com`에서 읽을 수 없으므로, 옮길 기록이 있는 사람에게만 알린다.
 * 기록은 서버로 보내지 않는다. 통일이 끝나면 이 컴포넌트는 지운다.
 */
export function ApexBackupNotice({ hostname }: { hostname?: string }) {
  const [saved, setSaved] = useState<SavedRecords | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if ((hostname ?? window.location.hostname) !== APEX_HOST) return
    const read = () => setSaved(readSavedRecords())
    read()
    // 후보 저장은 같은 탭에서 storage 이벤트를 내지 않아, 화면으로 돌아올 때도 다시 읽는다.
    window.addEventListener('focus', read)
    window.addEventListener('storage', read)
    return () => {
      window.removeEventListener('focus', read)
      window.removeEventListener('storage', read)
    }
  }, [hostname])

  if (!saved || (!saved.candidates && !saved.others)) return null

  function backup() {
    try {
      downloadCandidates('backup')
      setError('')
      setMessage('파일 저장을 요청했습니다. 다운로드 폴더를 확인해주세요.')
    } catch {
      setMessage('')
      setError('백업 파일을 만들지 못했습니다. 저장한 후보를 다시 확인해주세요.')
    }
  }

  return (
    <section
      aria-label="저장 기록 옮기기 안내"
      className="mx-auto my-4 w-full max-w-xl space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
    >
      <h2 className="font-semibold">
        곧 주소가 www.ipjuhae.com으로 통일됩니다
      </h2>
      <p>
        지금 주소에서 이 브라우저에 저장한 기록은 새 주소에서 보이지 않습니다.
        로그인도 다시 해야 합니다.
      </p>
      {saved.candidates && (
        <>
          <ol className="list-decimal space-y-1 pl-5">
            <li>후보 백업 파일을 내려받습니다.</li>
            <li>
              새 주소의 ‘후보 백업 파일 선택’에서 그 파일을 열어 복원합니다.
            </li>
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={backup}>
              후보 백업 내려받기
            </Button>
            <a
              href={RESTORE_URL}
              className="font-semibold underline underline-offset-4"
            >
              새 주소에서 복원하기
            </a>
          </div>
          <p>파일에는 입력 금액과 후보 별칭이 들어 있습니다.</p>
        </>
      )}
      {saved.others && (
        <p>
          계약 당일 체크, 내 질문 목록, 등기부 비교 기준은 백업 파일에 들어가지
          않습니다. 필요한 내용은 미리 적어두세요.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
