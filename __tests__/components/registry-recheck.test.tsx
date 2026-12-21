// @vitest-environment jsdom
/**
 * 등기부 재확인(F5): 계약 전 기준 저장과 비교. 기존 동작(위험 계산 반영)은 그대로다.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { RegistryQuickImport } from '@/components/registry-quick-import'
import { REGISTRY_BASELINE_KEY } from '@/lib/registry-diff'

const BEFORE = '【을구】 1 근저당권설정 채권최고액 금 120,000,000원'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function setup() {
  const onApplyMortgage = vi.fn()
  const onFlagsDetected = vi.fn()
  render(
    <RegistryQuickImport onApplyMortgage={onApplyMortgage} onFlagsDetected={onFlagsDetected} />,
  )
  fireEvent.click(screen.getByRole('button', { name: '등기부 자동 분석 열기' }))
  return { onApplyMortgage, onFlagsDetected }
}

function analyze(text: string) {
  fireEvent.change(screen.getByLabelText('등기부등본 갑구·을구 텍스트'), {
    target: { value: text },
  })
  fireEvent.click(screen.getByRole('button', { name: '채권최고액·위험신호 추출하기' }))
}

const panel = () => screen.getByRole('region', { name: '계약 전 기준과 비교' })
const compare = () => {
  fireEvent.click(screen.getByRole('button', { name: '기준과 비교' }))
  return within(panel())
}

describe('RegistryQuickImport 등기부 재확인', () => {
  it('분석 결과는 지금처럼 위험 계산에 반영된다', () => {
    const { onApplyMortgage, onFlagsDetected } = setup()
    analyze(BEFORE)
    expect(onApplyMortgage).toHaveBeenCalledWith(12000)
    expect(onFlagsDetected).toHaveBeenCalledOnce()
  })

  it('기준이 없으면 저장 버튼만 있고, 저장하면 합계와 신호 코드만 남긴다', () => {
    setup()
    analyze(`소유자 홍길동\n${BEFORE}\n【갑구】 2 가압류`)
    expect(screen.queryByRole('button', { name: '기준과 비교' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '계약 전 기준으로 저장' }))
    const saved = JSON.parse(localStorage.getItem(REGISTRY_BASELINE_KEY) ?? 'null')
    expect(Object.keys(saved).sort()).toEqual(
      ['checkedAt', 'flagCodes', 'mortgageMaxManwon', 'version'].sort(),
    )
    expect(saved).toMatchObject({ version: 1, mortgageMaxManwon: 12000, flagCodes: ['provisional_seizure'] })
    expect(JSON.stringify(saved)).not.toContain('홍길동')
    expect(within(panel()).getByRole('status').textContent).toContain('저장했습니다')
    expect(screen.getByRole('button', { name: '기준과 비교' })).toBeTruthy()
  })

  it('잔금일 등기부에서 근저당이 늘고 위험 신호가 생기면 달라진 점을 보여준다', () => {
    setup()
    analyze(BEFORE)
    fireEvent.click(screen.getByRole('button', { name: '계약 전 기준으로 저장' }))

    analyze(`${BEFORE}\n2 근저당권설정 채권최고액 금 30,000,000원\n【갑구】 3 압류 ○○세무서`)
    const result = compare().getByRole('status').textContent ?? ''
    expect(result).toContain('3,000만원 늘었습니다')
    expect(result).toContain('1억 2,000만원 → 1억 5,000만원')
    expect(result).toContain('새로 보이는 위험 신호: 압류')
    expect(result).not.toContain('안전')
  })

  it('채권최고액이 0원이 되면 말소 여부를 원본에서 확인하라고 알린다', () => {
    setup()
    analyze(BEFORE)
    fireEvent.click(screen.getByRole('button', { name: '계약 전 기준으로 저장' }))
    analyze('【을구】 1 근저당권말소 채권최고액 금 120,000,000원 (말소됨)')
    expect(compare().getByRole('status').textContent).toContain('채권최고액을 찾지 못했습니다')
  })

  it('달라진 게 없어도 안전하다고 하지 않는다', () => {
    setup()
    analyze(BEFORE)
    fireEvent.click(screen.getByRole('button', { name: '계약 전 기준으로 저장' }))
    analyze(BEFORE)
    const text = compare().getByRole('status').textContent ?? ''
    expect(text).toBe('입력하신 두 등기부에서 달라진 항목을 찾지 못했습니다.')
    expect(panel().textContent).not.toContain('안전합니다')
  })

  it('읽을 수 없는 텍스트는 저장할 수 없고 비교하면 "비교할 수 없음"', () => {
    setup()
    analyze(BEFORE)
    fireEvent.click(screen.getByRole('button', { name: '계약 전 기준으로 저장' }))
    analyze('아무 관련 없는 글')
    expect(
      (screen.getByRole('button', { name: '계약 전 기준으로 저장' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    const text = compare().getByRole('status').textContent ?? ''
    expect(text).toContain('비교할 수 없음')
    expect(text).not.toContain('달라진 항목을 찾지 못했습니다')
  })

  it('사진 분석이 실패하면 이전 결과로 비교하지 않고 "비교할 수 없음"', async () => {
    setup()
    analyze(BEFORE)
    fireEvent.click(screen.getByRole('button', { name: '계약 전 기준으로 저장' }))

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: '분석 실패' }), { status: 500 })),
    )
    fireEvent.click(screen.getByRole('button', { name: '캡처 사진 AI 분석' }))
    const file = new File(['x'], 'r.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('등기부등본 캡처 이미지 선택'), {
      target: { files: [file] },
    })
    await screen.findByRole('alert')
    expect(compare().getByRole('status').textContent).toContain('비교할 수 없음')
  })

  it('새 사진을 분석하는 동안에는 이전 결과로 저장하거나 비교하지 않는다', async () => {
    setup()
    analyze(BEFORE)
    fireEvent.click(screen.getByRole('button', { name: '계약 전 기준으로 저장' }))
    compare()
    expect(within(panel()).getByText(/달라진 항목을 찾지 못했습니다/)).toBeTruthy()

    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    fireEvent.click(screen.getByRole('button', { name: '캡처 사진 AI 분석' }))
    const file = new File(['x'], 'r.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('등기부등본 캡처 이미지 선택'), {
      target: { files: [file] },
    })

    const p = within(panel())
    expect(p.queryByText(/달라진 항목을 찾지 못했습니다/)).toBeNull()
    expect((p.getByRole('button', { name: '기준과 비교' }) as HTMLButtonElement).disabled).toBe(true)
    expect(
      (p.getByRole('button', { name: '계약 전 기준으로 저장' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('손상된 기준은 읽지 못했다고 알리고 비교할 수 없다', () => {
    localStorage.setItem(REGISTRY_BASELINE_KEY, '{broken')
    setup()
    expect(panel().textContent).toContain('저장된 기준을 읽지 못했습니다')
    analyze(BEFORE)
    expect(compare().getByRole('status').textContent).toContain('비교할 수 없음')
  })

  it('원본 등기부를 직접 확인하라는 안내를 항상 보인다', () => {
    setup()
    analyze(BEFORE)
    expect(panel().textContent).toContain('원본 등기부를 꼭 직접 확인하세요')
  })
})
