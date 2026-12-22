// @vitest-environment jsdom
/**
 * 계약 당일 체크시트의 잔금일 .ics와 등기부 기준 안내(F5).
 * 새 조작은 도구 이용 측정 이벤트를 보내지 않는다.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'

const { track } = vi.hoisted(() => ({ track: vi.fn() }))
vi.mock('@/lib/analytics-client', () => ({ track }))

import { ContractDayChecklist } from '@/components/tools/contract-day-checklist'
import { REGISTRY_BASELINE_KEY } from '@/lib/registry-diff'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const section = () => screen.getByRole('region', { name: '잔금일 등기부 다시 확인' })

describe('ContractDayChecklist 잔금일 재확인', () => {
  it('잔금일을 넣으면 .ics를 내려받고 측정 이벤트는 보내지 않는다', async () => {
    const blobs: Blob[] = []
    const createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob)
      return 'blob:qa'
    })
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    render(<ContractDayChecklist />)
    const button = within(section()).getByRole('button', { name: '캘린더 파일(.ics) 받기' })
    expect((button as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(within(section()).getByLabelText('잔금일'), {
      target: { value: '2027-01-15' },
    })
    fireEvent.click(button)

    expect(click).toHaveBeenCalledOnce()
    expect(blobs[0].type).toContain('text/calendar')
    const ics = await blobs[0].text()
    expect(ics).toContain('DTSTART;VALUE=DATE:20270115')
    expect(ics).toContain('\r\n')
    expect(within(section()).getByRole('status').textContent).toContain('내려받았습니다')
    expect(track).not.toHaveBeenCalled()
  })

  it('기준이 없으면 /check에서 먼저 저장하라고 안내한다', () => {
    render(<ContractDayChecklist />)
    expect(section().textContent).toContain('아직 계약 전 기준이 없습니다')
    expect(
      within(section()).getByRole('link', { name: '등기부 분석하고 기준 저장하기 →' }),
    ).toHaveProperty('pathname', '/check')
    expect(section().textContent).toContain('원본 등기부를 꼭 직접 확인하세요')
  })

  it('저장된 기준이 있으면 /check에서 새 등기부로 비교하라고 안내한다', () => {
    localStorage.setItem(
      REGISTRY_BASELINE_KEY,
      JSON.stringify({
        version: 1,
        checkedAt: '2026-12-01T03:00:00.000Z',
        mortgageMaxManwon: 12000,
        flagCodes: [],
      }),
    )
    render(<ContractDayChecklist />)
    const link = within(section()).getByRole('link', { name: '새 등기부로 기준과 비교하기 →' })
    expect(link).toHaveProperty('pathname', '/check')
    fireEvent.click(link)
    expect(track).not.toHaveBeenCalled()
  })

  it('손상된 기준은 다시 저장하라고 안내한다', () => {
    localStorage.setItem(REGISTRY_BASELINE_KEY, '{broken')
    render(<ContractDayChecklist />)
    expect(section().textContent).toContain('읽지 못했습니다')
  })
})
