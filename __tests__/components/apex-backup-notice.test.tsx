// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ApexBackupNotice } from '@/components/apex-backup-notice'
import { CANDIDATES_KEY, encodeCandidates } from '@/lib/check-candidates'
import { QUESTION_KEY } from '@/lib/community-follow-up'
import { CONTRACT_DAY_KEY } from '@/lib/contract-day'
import { REGISTRY_BASELINE_KEY } from '@/lib/registry-diff'

const candidate = {
  id: 'qa',
  label: '후보 A',
  savedAt: '2026-10-11T14:00:00Z',
  input: {
    marketPriceManwon: 40000,
    depositManwon: 30000,
    mortgageMaxManwon: 0,
    priorDepositsManwon: 0,
  },
  checked: [true, false, false, false],
}
const saveCandidate = () =>
  localStorage.setItem(CANDIDATES_KEY, encodeCandidates([candidate]))
const notice = () =>
  screen.queryByRole('region', { name: '저장 기록 옮기기 안내' })

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('ApexBackupNotice', () => {
  it.each(['www.ipjuhae.com', 'ipjuhae-production.fly.dev', 'localhost'])(
    '%s에서는 기록이 있어도 띄우지 않는다',
    (hostname) => {
      saveCandidate()
      render(<ApexBackupNotice hostname={hostname} />)
      expect(notice()).toBeNull()
    },
  )

  it('옮길 기록이 없으면 띄우지 않는다', () => {
    render(<ApexBackupNotice hostname="ipjuhae.com" />)
    expect(notice()).toBeNull()
  })

  it('후보가 있으면 백업 파일을 내려받고 새 주소로 안내한다', () => {
    saveCandidate()
    const createObjectURL = vi.fn(() => 'blob:qa')
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }),
    )
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    render(<ApexBackupNotice hostname="ipjuhae.com" />)
    expect(
      screen.getByRole('link', { name: '새 주소에서 복원하기' }),
    ).toHaveProperty('href', 'https://www.ipjuhae.com/check#candidates')
    fireEvent.click(screen.getByRole('button', { name: '후보 백업 내려받기' }))
    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
    expect(screen.getByRole('status').textContent).toContain('다운로드 폴더')
  })

  it.each([
    [CONTRACT_DAY_KEY, JSON.stringify(['before-1'])],
    [QUESTION_KEY, JSON.stringify(['11111111-1111-4111-8111-111111111111'])],
    [
      REGISTRY_BASELINE_KEY,
      JSON.stringify({
        version: 1,
        checkedAt: '2026-12-01T03:00:00.000Z',
        mortgageMaxManwon: 0,
        flagCodes: [],
      }),
    ],
  ])('%s만 있으면 파일로 옮길 수 없다고 알린다', (key, value) => {
    localStorage.setItem(key, value)
    render(<ApexBackupNotice hostname="ipjuhae.com" />)
    expect(notice()?.textContent).toContain('백업 파일에 들어가지')
    expect(notice()?.textContent).toContain('등기부 비교 기준')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('저장값이 손상돼도 화면이 깨지지 않는다', () => {
    localStorage.setItem(CANDIDATES_KEY, '{broken')
    localStorage.setItem(CONTRACT_DAY_KEY, '{broken')
    localStorage.setItem(REGISTRY_BASELINE_KEY, '{broken')
    render(<ApexBackupNotice hostname="ipjuhae.com" />)
    expect(notice()).toBeNull()
  })

  it('나중에 후보를 저장하고 화면으로 돌아오면 띄운다', () => {
    render(<ApexBackupNotice hostname="ipjuhae.com" />)
    saveCandidate()
    fireEvent.focus(window)
    expect(notice()).not.toBeNull()
  })
})
