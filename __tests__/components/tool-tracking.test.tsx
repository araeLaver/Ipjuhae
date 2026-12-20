// @vitest-environment jsdom
/**
 * 무료 도구 이용 측정: 조작 전에는 세지 않고, 결과는 화면당 한 번만 센다.
 */
import { StrictMode, type ComponentType } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const { track } = vi.hoisted(() => ({ track: vi.fn() }))
vi.mock('@/lib/analytics-client', () => ({ track }))
vi.mock('@/lib/attribution', () => ({ getAttribution: () => ({ from: 'cafe' }) }))

import { BrokerFeeCalculator } from '@/components/tools/broker-fee-calculator'
import { ContractDayChecklist } from '@/components/tools/contract-day-checklist'
import { HugCheckCalculator } from '@/components/tools/hug-check-calculator'
import { MoveOutCalculator } from '@/components/tools/move-out-calculator'
import { Renewal5PctCalculator } from '@/components/tools/renewal-5pct-calculator'
import { RentConvertCalculator } from '@/components/tools/rent-convert-calculator'
import { SpecialTermsGenerator } from '@/components/tools/special-terms-generator'

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  window.localStorage.clear()
})

const AMOUNT = '98765'
const change = (el: Element, value: string) => fireEvent.change(el, { target: { value } })
const results = () => track.mock.calls.filter(([name]) => name === 'tool_result_viewed')

/** 기본값으로 결과가 바로 보이는 도구들. operate는 서로 다른 조작을 두 번 이상 한다. */
const cases: Array<[string, ComponentType, () => void, string]> = [
  [
    'broker_fee',
    BrokerFeeCalculator,
    () => {
      change(screen.getByLabelText('보증금 (만 원)'), AMOUNT)
      fireEvent.click(screen.getByRole('button', { name: '주택 매매' }))
    },
    '익명으로 질문 올리기',
  ],
  [
    'renewal_5pct',
    Renewal5PctCalculator,
    () => {
      change(screen.getByLabelText('현재 보증금 (만 원)'), AMOUNT)
      fireEvent.click(screen.getByRole('button', { name: '계약갱신청구권 행사' }))
    },
    '익명으로 질문 올리기',
  ],
  [
    'move_out',
    MoveOutCalculator,
    () => {
      change(screen.getByLabelText('집주인 요구 수리·청소비 (만 원, 선택)'), AMOUNT)
      fireEvent.click(screen.getByRole('button', { name: '감가상각 분담 제안' }))
    },
    '익명으로 질문 올리기',
  ],
  [
    'rent_convert',
    RentConvertCalculator,
    () => {
      change(screen.getByLabelText('기존 전세금 (만원)'), AMOUNT)
      fireEvent.click(screen.getByRole('button', { name: '월세 → 전세 환산' }))
    },
    '계약 당일 체크시트',
  ],
  [
    'special_terms',
    SpecialTermsGenerator,
    () => {
      fireEvent.click(screen.getByRole('checkbox', { name: /반려동물/ }))
      fireEvent.click(screen.getByRole('checkbox', { name: /다가구/ }))
    },
    'HUG 126% 보증보험 계산기',
  ],
  [
    'contract_day',
    ContractDayChecklist,
    () => {
      const boxes = screen.getAllByRole('checkbox')
      fireEvent.click(boxes[0])
      fireEvent.click(boxes[1])
    },
    '보증금·등기부 10초 안전 진단 →',
  ],
]

describe('도구 이용 측정', () => {
  it.each(cases)('%s: 조작 전 0회, 여러 번 조작해도 1회', (tool, Tool, operate, cta) => {
    render(
      <StrictMode>
        <Tool />
      </StrictMode>
    )
    expect(track).not.toHaveBeenCalled()

    operate()
    expect(results()).toEqual([
      ['tool_result_viewed', { properties: { surface: 'web', tool, from: 'cafe' } }],
    ])

    fireEvent.click(screen.getByRole('link', { name: cta }))
    expect(track).toHaveBeenLastCalledWith('tool_cta_clicked', {
      properties: { surface: 'web', tool },
    })
    expect(JSON.stringify(track.mock.calls)).not.toContain(AMOUNT)
  })

  it('hug_check: 입력만으로는 세지 않고, 다시 계산해도 1회', () => {
    render(<HugCheckCalculator />)
    const run = () =>
      fireEvent.click(screen.getByRole('button', { name: 'HUG 가입 가능성 계산하기' }))

    change(screen.getByLabelText('공동주택 공시가격 (만원)'), AMOUNT)
    change(screen.getByLabelText('내 전세 보증금 (만원)'), '20000')
    expect(track).not.toHaveBeenCalled()

    run()
    change(screen.getByLabelText('내 전세 보증금 (만원)'), '21000')
    run()
    expect(results()).toEqual([
      ['tool_result_viewed', { properties: { surface: 'web', tool: 'hug_check', from: 'cafe' } }],
    ])

    fireEvent.click(screen.getByRole('link', { name: '보증보험 특약 바로 생성하기' }))
    expect(track).toHaveBeenLastCalledWith('tool_cta_clicked', {
      properties: { surface: 'web', tool: 'hug_check' },
    })
    expect(JSON.stringify(track.mock.calls)).not.toContain(AMOUNT)
  })

  it('유효한 결과가 없으면 조작해도 세지 않고, 유효해지면 센다', () => {
    render(<RentConvertCalculator />)
    const jeonse = screen.getByLabelText('기존 전세금 (만원)')

    change(jeonse, '')
    expect(results()).toHaveLength(0)
    change(jeonse, '30000')
    expect(results()).toHaveLength(1)
  })

  it('알림 신청 이메일 입력은 도구 조작으로 세지 않는다', () => {
    render(<SpecialTermsGenerator />)
    change(screen.getByLabelText('알림 받을 이메일 주소'), 'a@example.com')
    expect(track).not.toHaveBeenCalled()
  })

  it('지난번 체크 상태를 불러온 것만으로는 세지 않는다', () => {
    window.localStorage.setItem('ipjuhae_contract_day_checked_v1', JSON.stringify(['x']))
    render(<ContractDayChecklist />)
    expect(track).not.toHaveBeenCalled()
  })
})
