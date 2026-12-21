// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CheckReminderForm, CheckReminderNotice } from '@/components/check-reminder-form'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function stubFetch(enabled: boolean, postStatus = 200) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'POST'
      ? new Response(JSON.stringify(postStatus === 200 ? { ok: true } : { error: '잠시 후 다시 시도해 주세요.' }), { status: postStatus })
      : new Response(JSON.stringify({ enabled }), { status: 200 })
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('잔금일 전날 알림 신청', () => {
  it('꺼져 있으면 아무것도 보이지 않는다', async () => {
    const fetchMock = stubFetch(false)
    const { container } = render(<CheckReminderForm />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(container.innerHTML).toBe('')
  })

  it('동의 없이 누르면 보내지 않고, 동의하면 이메일·날짜만 보낸다', async () => {
    const fetchMock = stubFetch(true)
    render(<CheckReminderForm />)
    await screen.findByText('잔금일 전날 알림 받기')
    fireEvent.change(screen.getByLabelText('이메일'), { target: { value: 'a@b.co' } })
    fireEvent.change(screen.getByLabelText('잔금일'), { target: { value: '2027-01-10' } })
    fireEvent.submit(screen.getByRole('button', { name: '알림 신청' }).closest('form')!)
    expect(await screen.findByRole('alert')).toHaveTextContent('동의해 주세요')
    expect(fetchMock.mock.calls.filter(([, i]) => i?.method === 'POST')).toHaveLength(0)

    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.submit(screen.getByRole('button', { name: '알림 신청' }).closest('form')!)
    expect(await screen.findByText('잔금일 전날 알림을 신청했습니다.')).toBeInTheDocument()
    const post = fetchMock.mock.calls.find(([, i]) => i?.method === 'POST')!
    expect(JSON.parse(String(post[1]!.body))).toEqual({ email: 'a@b.co', balanceDay: '2027-01-10', consent: true })
  })

  it('서버 오류는 화면에 그대로 보인다', async () => {
    stubFetch(true, 429)
    render(<CheckReminderForm />)
    await screen.findByText('잔금일 전날 알림 받기')
    fireEvent.change(screen.getByLabelText('이메일'), { target: { value: 'a@b.co' } })
    fireEvent.change(screen.getByLabelText('잔금일'), { target: { value: '2027-01-10' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.submit(screen.getByRole('button', { name: '알림 신청' }).closest('form')!)
    expect(await screen.findByRole('alert')).toHaveTextContent('잠시 후 다시 시도해 주세요.')
  })

  it('취소 링크로 돌아오면 결과 없이도(기능이 꺼져 있어도) 취소됐다고 알린다', async () => {
    window.history.replaceState(null, '', '/check?reminder=cancelled')
    render(<CheckReminderNotice />)
    expect(await screen.findByRole('status')).toHaveTextContent('잔금일 알림을 취소했습니다')
    window.history.replaceState(null, '', '/')
  })

  it('쿼리가 없으면 안내를 보이지 않는다', () => {
    const { container } = render(<CheckReminderNotice />)
    expect(container.innerHTML).toBe('')
  })
})
