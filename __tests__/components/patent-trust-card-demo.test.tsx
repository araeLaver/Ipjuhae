// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PatentTrustCardDemo } from '@/components/demo/patent-trust-card-demo'

describe('PatentTrustCardDemo', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('simulates Trust Card issuance, recipient view, instant revocation, and mortgage-change S3->S2 rollback without calling fetch', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    render(<PatentTrustCardDemo />)

    expect(screen.getByText(/체험용 인터랙티브 시뮬레이터/)).toBeTruthy()
    expect(screen.getByText('91')).toBeTruthy()

    // 1. Issue S3 Trust Card
    fireEvent.click(screen.getByRole('button', { name: '최소공개 Trust Card 발급하기' }))
    expect(screen.getByText('활성 (ISSUED)')).toBeTruthy()
    expect(screen.getByText('계약체결 대기 (S3 고정)')).toBeTruthy()

    // 2. Recipient views card -> 200 allowed
    fireEvent.click(screen.getByRole('button', { name: '상대방 시점으로 카드 열람 테스트' }))
    expect(screen.getByRole('status').textContent).toContain('200 열람 허용')

    // 3. Instant revocation -> Revocation Barrier + DESTROYED + 403 on subsequent view
    fireEvent.click(screen.getByRole('button', { name: 'Trust Card 즉시 회수 (접근 차단)' }))
    expect(screen.getByText('회수됨 (REVOKED)')).toBeTruthy()
    expect(screen.getByText('COMPLETED')).toBeTruthy()
    expect(screen.getByText(/epoch=2 · DESTROYED/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '상대방 시점으로 카드 열람 테스트' }))
    expect(screen.getByRole('status').textContent).toContain('403 접근 차단')

    // 4. Re-issue in S3 and simulate mortgage change -> automatic S3->S2 rollback
    fireEvent.click(screen.getByRole('button', { name: '최소공개 Trust Card 발급하기' }))
    expect(screen.getByText('계약체결 대기 (S3 고정)')).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', { name: '계약 직전 근저당 추가(권리변동) 시뮬레이션' })
    )
    expect(screen.getByText('조건협상 자동 롤백 (S2)')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('자동 롤백')

    fireEvent.click(screen.getByRole('button', { name: '상대방 시점으로 카드 열람 테스트' }))
    expect(screen.getByRole('status').textContent).toContain('403 접근 차단')

    // Demo isolation invariant: zero production API requests
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
