// @vitest-environment jsdom
/**
 * 알림 이메일 본문 검증.
 * 이스케이프된 문자열 모양이 아니라, 메일 앱처럼 HTML을 해석한 결과(태그·링크 주소)를 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ query: vi.fn(), queryOne: vi.fn() }))
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn() }))

import { query, queryOne } from '@/lib/db'
import { sendEmail } from '@/lib/email'
import { createNotification, notifyNewMessage } from '@/lib/notifications'

const BASE_URL = 'https://www.example.test'

function mockRecipient(emailEnabled?: boolean) {
  vi.mocked(queryOne).mockImplementation(async (sql: string) => {
    if (sql.includes('notification_preferences')) {
      return emailEnabled === undefined ? null : { email_enabled: emailEnabled }
    }
    return { email: 'recipient@example.test' }
  })
}

function sentEmail() {
  expect(sendEmail).toHaveBeenCalledTimes(1)
  const mail = vi.mocked(sendEmail).mock.calls[0][0]
  return { ...mail, doc: new DOMParser().parseFromString(mail.html, 'text/html') }
}

function hrefs(doc: Document) {
  return Array.from(doc.querySelectorAll('a')).map((a) => a.getAttribute('href'))
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('NEXT_PUBLIC_BASE_URL', BASE_URL)
  vi.mocked(query).mockResolvedValue([])
  vi.mocked(sendEmail).mockResolvedValue({ success: true })
  mockRecipient()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('알림 이메일 HTML', () => {
  it('이름과 메시지에 든 태그는 글자로만 보이고 링크는 그대로 동작한다', async () => {
    const fromName = '<a href="https://evil.example">김철수</a>'
    const preview = '<img src=x onerror="alert(1)"> 안녕하세요'
    await notifyNewMessage({ toUserId: 'u1', fromName, conversationId: 'c1', preview })

    const { doc } = sentEmail()
    expect(hrefs(doc)).toEqual([`${BASE_URL}/messages/c1`, `${BASE_URL}/settings/notifications`])
    expect(doc.querySelector('img')).toBeNull()
    expect(doc.querySelector('h2')?.textContent).toBe(`${fromName}님의 새 메시지`)
    expect(doc.querySelector('p')?.textContent).toBe(preview)
  })

  it('쿼리가 붙은 링크도 해석하면 원래 주소와 같다', async () => {
    await createNotification({
      userId: 'u1', type: 'reference_request', title: '제목', body: '본문',
      link: '/profile?tab=references&from=email',
    })

    expect(hrefs(sentEmail().doc)[0]).toBe(`${BASE_URL}/profile?tab=references&from=email`)
  })

  it('링크 값에 따옴표가 있어도 속성이나 태그가 늘지 않는다', async () => {
    const link = '/x" onclick="alert(1)"><script>alert(1)</script>'
    await createNotification({ userId: 'u1', type: 'new_message', title: '제목', body: '본문', link })

    const { doc } = sentEmail()
    expect(hrefs(doc)[0]).toBe(`${BASE_URL}${link}`)
    expect(doc.querySelector('a')?.hasAttribute('onclick')).toBe(false)
    expect(doc.querySelector('script')).toBeNull()
  })

  it('링크가 없으면 첫 화면으로 연결한다', async () => {
    await createNotification({ userId: 'u1', type: 'new_message', title: '제목', body: '본문' })
    expect(hrefs(sentEmail().doc)[0]).toBe(BASE_URL)
  })
})

describe('알림 이메일 제목과 텍스트 본문', () => {
  it('특수문자는 그대로 두고 줄바꿈만 공백으로 바꾼다', async () => {
    await createNotification({
      userId: 'u1', type: 'new_message',
      title: 'A&B "집"\r\nBcc: x@example.test', body: '1 < 2\n\n다음 줄',
    })

    const { subject, text } = sentEmail()
    expect(subject).toBe('[입주해] A&B "집" Bcc: x@example.test')
    expect(text).toBe('A&B "집" Bcc: x@example.test\n\n1 < 2 다음 줄')
  })
})

describe('수신 설정', () => {
  it('끄면 이메일은 안 보내고 앱 내 알림은 원문 그대로 남긴다', async () => {
    mockRecipient(false)
    await createNotification({ userId: 'u1', type: 'new_message', title: 'A&B', body: '본문' })

    expect(sendEmail).not.toHaveBeenCalled()
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO notifications'),
      ['u1', 'new_message', 'A&B', '본문', null, '{}'],
    )
  })
})
