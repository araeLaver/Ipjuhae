// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RentConvertCalculator } from '@/components/tools/rent-convert-calculator'

describe('RentConvertCalculator', () => {
  afterEach(() => {
    cleanup()
  })

  it('calculates default jeonse->monthly conversion and switches cleanly to monthly->jeonse mode', () => {
    render(<RentConvertCalculator />)

    // Default: jeonse 30000 -> deposit 10000 at 4.5% => 75만원
    expect(screen.getByText(/적정 월세 계산 결과/)).toBeTruthy()
    expect(screen.getAllByText('월 75만원').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/집주인 · 중개사 반전세 조건 협상 카톡 초안/)).toBeTruthy()

    // Switch to monthly -> jeonse preset (deposit 5000, monthly 80, rate 5.0% => 19200 + 5000 = 24200 = 2억 4,200만원)
    fireEvent.click(screen.getByRole('button', { name: '보증금 5천 · 월세 80만' }))
    expect(screen.getByText(/전세 환산 보증금/)).toBeTruthy()
    expect(screen.getByText('약 2억 4,200만원')).toBeTruthy()
  })
})
