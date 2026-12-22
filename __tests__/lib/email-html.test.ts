// @vitest-environment jsdom
/**
 * 메일 HTML에 외부 입력값이 태그로 들어가지 않고, 링크와 토큰이 그대로인지 확인한다.
 * fetch와 nodemailer를 모두 가로채므로 실제 메일은 나가지 않는다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { sendMail } = vi.hoisted(() => {
  // lib/email.ts가 불러올 때 한 번 읽는 값이라 import보다 먼저 정한다.
  process.env.EMAIL_PROVIDER = 'resend'
  return { sendMail: vi.fn() }
})
vi.mock('nodemailer', () => {
  const createTransport = () => ({ sendMail })
  return { createTransport, default: { createTransport } }
})

import {
  sendDocumentStatusEmail,
  sendMagicLink,
  sendReferenceRequestEmail,
  sendWelcomeEmail,
} from '@/lib/email'

const BASE_URL = 'https://www.example.test'
const TO = 'recipient@example.test'
const EVIL = '<a href="https://evil.example">김철수</a> & "친구"'
// 토큰에 HTML 특수문자가 있어도 해석한 주소는 원래 값이어야 한다.
const TOKEN = "aB3/x+y=&z'"

const fetchMock = vi.fn()

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const hrefs = (doc: Document) => Array.from(doc.querySelectorAll('a')).map((a) => a.getAttribute('href'))

function sentEmail() {
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const mail = JSON.parse(fetchMock.mock.calls[0][1].body) as { subject: string; html: string; text: string }
  return { ...mail, doc: parse(mail.html) }
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_BASE_URL', BASE_URL)
  vi.stubEnv('RESEND_API_KEY', 'test-key')
  vi.stubEnv('SMTP_HOST', '')
  fetchMock.mockReset().mockImplementation(async () => new Response(JSON.stringify({ id: 'm1' })))
  sendMail.mockReset().mockResolvedValue({})
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('메일 HTML 이스케이프', () => {
  it('추천서 요청: 이름은 글자로만 보이고 설문 링크는 그대로다', async () => {
    const surveyUrl = `${BASE_URL}/reference/survey/${TOKEN}`
    await sendReferenceRequestEmail(TO, EVIL, surveyUrl)

    const { doc, text, subject } = sentEmail()
    expect(hrefs(doc)).toEqual([surveyUrl])
    expect(doc.querySelector('strong')?.textContent).toBe(EVIL)
    expect(text).toBe(`${EVIL}님이 레퍼런스를 요청했습니다. 설문 응답: ${surveyUrl}`)
    expect(subject).toContain(EVIL)
  })

  it('가입 환영: 이름은 글자로만 보이고 프로필 링크는 그대로다', async () => {
    await sendWelcomeEmail(TO, EVIL)

    const { doc } = sentEmail()
    expect(hrefs(doc)).toEqual([`${BASE_URL}/profile`])
    expect(doc.body.textContent).toContain(`안녕하세요, ${EVIL}님!`)
  })

  it('서류 반려: 종류와 사유는 글자로만 보이고 텍스트 본문은 원문이다', async () => {
    await sendDocumentStatusEmail(TO, EVIL, 'rejected', '<img src=x> 사진 & 이름 확인')

    const { doc, text } = sentEmail()
    expect(hrefs(doc)).toEqual([`${BASE_URL}/profile/verification`])
    expect(doc.querySelector('img')).toBeNull()
    expect(doc.querySelector('h1')?.textContent).toContain(EVIL)
    expect(doc.body.textContent).toContain('<img src=x> 사진 & 이름 확인')
    expect(text).toBe(`${EVIL} 반려 - 사유: <img src=x> 사진 & 이름 확인`)
  })
})

describe('로그인 링크 메일', () => {
  const expected = `${BASE_URL}/api/auth/magic-link?token=${TOKEN}`

  it('Resend로 보낼 때 링크와 토큰이 그대로다', async () => {
    await sendMagicLink(TO, TOKEN, BASE_URL)

    const { doc, text } = sentEmail()
    expect(hrefs(doc)).toEqual([expected])
    expect(text).toContain(expected)
  })

  it('돌아갈 경로가 있으면 인코딩해서 링크 끝에 붙인다', async () => {
    await sendMagicLink(TO, TOKEN, BASE_URL, '/check?from=home')

    const { doc } = sentEmail()
    expect(hrefs(doc)).toEqual([`${expected}&redirect=%2Fcheck%3Ffrom%3Dhome`])
  })

  it('SMTP로 보낼 때 링크와 토큰이 그대로다', async () => {
    vi.stubEnv('SMTP_HOST', 'smtp.example.test')
    await sendMagicLink(TO, TOKEN, BASE_URL)

    expect(fetchMock).not.toHaveBeenCalled()
    const mail = sendMail.mock.calls[0][0]
    expect(hrefs(parse(mail.html))).toEqual([expected])
    expect(mail.text).toContain(expected)
  })
})
