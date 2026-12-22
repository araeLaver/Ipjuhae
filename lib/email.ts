/**
 * 이메일 발송 모듈
 *
 * 지원 프로바이더:
 * - mock: 개발/테스트용 (콘솔 출력)
 * - resend: Resend
 * - sendgrid: SendGrid
 *
 * 환경변수:
 * - EMAIL_PROVIDER: 'mock' | 'resend' | 'sendgrid' (기본: mock)
 */

import { logger } from './logger'
import { buildUrl } from '@/lib/base-url'
import { escapeHtml } from './sanitize'

interface EmailResult {
  success: boolean
  messageId?: string
  error?: string
}

interface EmailOptions {
  to: string
  subject: string
  html: string
  text?: string
  from?: string
  idempotencyKey?: string
  timeoutMs?: number
}

type EmailProvider = 'mock' | 'resend' | 'sendgrid'

const EMAIL_PROVIDER: EmailProvider = process.env.EMAIL_PROVIDER === 'resend' || process.env.EMAIL_PROVIDER === 'sendgrid'
  ? process.env.EMAIL_PROVIDER
  : 'mock'
const EMAIL_FROM = process.env.EMAIL_FROM || 'noreply@ipjuhae.com'

function assertProductionReady(provider: EmailProvider): void {
  if (process.env.NODE_ENV === 'production' && provider === 'mock') {
    throw new Error('EMAIL_PROVIDER가 mock로 설정되어 있습니다. 운영에서는 resend 또는 sendgrid를 사용해야 합니다.')
  }
}

/**
 * Mock 이메일 발송 (개발용)
 */
async function sendMockEmail(options: EmailOptions): Promise<EmailResult> {
  logger.info('이메일 발송 (Mock)', { to: options.to, subject: options.subject })
  await new Promise(resolve => setTimeout(resolve, 100))
  return {
    success: true,
    messageId: `mock-${Date.now()}`,
  }
}

/**
 * Resend 이메일 발송
 * 문서: https://resend.com/docs/api-reference/emails/send-email
 */
export async function sendResendEmail(options: EmailOptions): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY

  if (!apiKey) {
    logger.error('Resend API 키 누락')
    return { success: false, error: '이메일 설정이 완료되지 않았습니다' }
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(options.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : {}),
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? 15_000),
      body: JSON.stringify({
        from: options.from || EMAIL_FROM,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      }),
    })

    const data = await response.json()

    if (response.ok && data.id) {
      logger.info('Resend 이메일 발송 성공', { to: options.to, messageId: data.id })
      return {
        success: true,
        messageId: data.id,
      }
    } else {
      logger.error('Resend 이메일 발송 실패', { to: options.to, error: data.message })
      return {
        success: false,
        error: data.message || '이메일 발송 실패',
      }
    }
  } catch (error) {
    logger.error('Resend 이메일 발송 오류', { to: options.to, error })
    return {
      success: false,
      error: error instanceof Error ? error.message : '이메일 발송 오류',
    }
  }
}

/**
 * SendGrid 이메일 발송
 * 문서: https://docs.sendgrid.com/api-reference/mail-send/mail-send
 */
async function sendSendGridEmail(options: EmailOptions): Promise<EmailResult> {
  const apiKey = process.env.SENDGRID_API_KEY

  if (!apiKey) {
    logger.error('SendGrid API 키 누락')
    return { success: false, error: '이메일 설정이 완료되지 않았습니다' }
  }

  try {
    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: options.to }] }],
        from: { email: EMAIL_FROM },
        subject: options.subject,
        content: [
          { type: 'text/html', value: options.html },
          ...(options.text ? [{ type: 'text/plain', value: options.text }] : []),
        ],
      }),
    })

    if (response.status === 202) {
      const messageId = response.headers.get('x-message-id') || `sg-${Date.now()}`
      logger.info('SendGrid 이메일 발송 성공', { to: options.to, messageId })
      return {
        success: true,
        messageId,
      }
    } else {
      const data = await response.json()
      logger.error('SendGrid 이메일 발송 실패', { to: options.to, error: data.errors })
      return {
        success: false,
        error: data.errors?.[0]?.message || '이메일 발송 실패',
      }
    }
  } catch (error) {
    logger.error('SendGrid 이메일 발송 오류', { to: options.to, error })
    return {
      success: false,
      error: error instanceof Error ? error.message : '이메일 발송 오류',
    }
  }
}

/**
 * 이메일 발송 (프로바이더 자동 선택)
 */
export async function sendEmail(options: EmailOptions): Promise<EmailResult> {
  assertProductionReady(EMAIL_PROVIDER)

  switch (EMAIL_PROVIDER) {
    case 'resend':
      return sendResendEmail(options)
    case 'sendgrid':
      return sendSendGridEmail(options)
    default:
      return sendMockEmail(options)
  }
}

/**
 * 회원가입 환영 이메일
 */
export async function sendWelcomeEmail(email: string, name: string): Promise<EmailResult> {
  return sendEmail({
    to: email,
    subject: '[입주해] 회원가입을 환영합니다!',
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #2563eb;">입주해에 오신 것을 환영합니다!</h1>
        <p>안녕하세요, ${escapeHtml(name || '회원')}님!</p>
        <p>입주해에 가입해 주셔서 감사합니다.</p>
        <p>지금 바로 프로필을 완성하고 신뢰점수를 높여보세요.</p>
        <a href="${escapeHtml(buildUrl('profile'))}"
           style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; margin-top: 16px;">
          프로필 완성하기
        </a>
      </div>
    `,
    text: `입주해에 오신 것을 환영합니다! 지금 바로 프로필을 완성하세요: ${buildUrl('profile')}`,
  })
}

/**
 * 레퍼런스 요청 이메일
 */
export async function sendReferenceRequestEmail(
  landlordEmail: string,
  tenantName: string,
  surveyUrl: string
): Promise<EmailResult> {
  return sendEmail({
    to: landlordEmail,
    subject: `[입주해] ${tenantName}님이 레퍼런스를 요청했습니다`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #2563eb;">레퍼런스 요청</h1>
        <p>안녕하세요!</p>
        <p><strong>${escapeHtml(tenantName)}</strong>님이 귀하에게 레퍼런스를 요청했습니다.</p>
        <p>아래 버튼을 클릭하여 간단한 설문에 응해주세요.</p>
        <a href="${escapeHtml(surveyUrl)}"
           style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; margin-top: 16px;">
          설문 응답하기
        </a>
        <p style="margin-top: 24px; color: #666; font-size: 14px;">
          이 링크는 7일 후 만료됩니다.
        </p>
      </div>
    `,
    text: `${tenantName}님이 레퍼런스를 요청했습니다. 설문 응답: ${surveyUrl}`,
  })
}

/**
 * Magic Link 로그인 이메일
 * - SMTP_HOST 환경변수가 있으면 nodemailer SMTP 발송
 * - 없으면 콘솔에 URL 출력 (개발 환경 fallback)
 */
export async function sendMagicLink(
  email: string,
  token: string,
  baseUrl: string,
  redirect?: string | null
): Promise<void> {
  // 토큰 부분은 예전 형식을 그대로 둔다(이미 나간 메일과 테스트가 이 형식을 쓴다).
  const magicLinkUrl =
    `${baseUrl}/api/auth/magic-link?token=${token}` +
    (redirect ? `&redirect=${encodeURIComponent(redirect)}` : '')

  if (process.env.SMTP_HOST) {
    let nodemailer: typeof import('nodemailer')
    try {
      nodemailer = await import('nodemailer')
    } catch {
      logger.error('nodemailer가 설치되지 않음 — npm install nodemailer 실행 필요')
      throw new Error('이메일 서비스를 사용할 수 없습니다')
    }

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT ?? 587) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })

    await transporter.sendMail({
      from: process.env.SMTP_FROM ?? process.env.SMTP_USER,
      to: email,
      subject: '[입주해] 로그인 링크',
      text: `아래 링크를 클릭하면 자동으로 로그인됩니다 (15분 내 사용):\n\n${magicLinkUrl}`,
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
          <h2 style="color: #111827;">입주해 로그인</h2>
          <p style="color: #374151;">아래 버튼을 클릭하면 자동으로 로그인됩니다.</p>
          <p style="color: #6b7280; font-size: 14px;">이 링크는 15분 동안 유효하며, 한 번만 사용할 수 있습니다.</p>
          <a
            href="${escapeHtml(magicLinkUrl)}"
            style="display:inline-block;margin-top:16px;padding:12px 24px;background-color:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;"
          >
            로그인하기
          </a>
          <p style="margin-top:24px;color:#9ca3af;font-size:12px;">
            이 이메일을 요청하지 않으셨다면 무시하셔도 됩니다.
          </p>
        </div>
      `,
    })

    logger.info('Magic Link 이메일 발송 성공', { to: email })
    return
  }

  const emailResult = await sendEmail({
    to: email,
    subject: '[입주해] 로그인 링크',
    text: `아래 링크를 클릭하면 자동으로 로그인됩니다 (15분 내 사용):\n\n${magicLinkUrl}`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h2 style="color: #111827;">입주해 로그인</h2>
        <p style="color: #374151;">아래 버튼을 클릭하면 자동으로 로그인됩니다.</p>
        <p style="color: #6b7280; font-size: 14px;">이 링크는 15분 동안 유효하며, 한 번만 사용할 수 있습니다.</p>
        <a
          href="${escapeHtml(magicLinkUrl)}"
          style="display:inline-block;margin-top:16px;padding:12px 24px;background-color:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;"
        >
          로그인하기
        </a>
        <p style="margin-top:24px;color:#9ca3af;font-size:12px;">
          이 이메일을 요청하지 않으셨다면 무시하셔도 됩니다.
        </p>
      </div>
    `,
  })

  if (!emailResult.success) {
    throw new Error(emailResult.error || '이메일 발송에 실패했습니다')
  }

  logger.info('Magic Link 이메일 발송 성공', { to: email })
  if (process.env.NODE_ENV !== 'production') {
    logger.info('=== Magic Link URL ===')
    logger.info(`받는 사람: ${email}`)
    logger.info(`Magic Link URL: ${magicLinkUrl}`)
    logger.info('🔗 Magic Link URL', { magicLinkUrl })
  }
  return
}

/**
 * 서류 승인/반려 알림 이메일
 */
export async function sendDocumentStatusEmail(
  email: string,
  documentType: string,
  status: 'approved' | 'rejected',
  reason?: string
): Promise<EmailResult> {
  const typeLabel = {
    employment: '재직증명서',
    income: '소득증명서',
    credit: '신용정보',
  }[documentType] || documentType

  const isApproved = status === 'approved'

  return sendEmail({
    to: email,
    subject: `[입주해] ${typeLabel} 심사 ${isApproved ? '승인' : '반려'} 안내`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: ${isApproved ? '#16a34a' : '#dc2626'};">
          ${escapeHtml(typeLabel)} ${isApproved ? '승인 완료' : '반려'}
        </h1>
        <p>안녕하세요!</p>
        <p>제출하신 <strong>${escapeHtml(typeLabel)}</strong>가 ${isApproved ? '승인되었습니다.' : '반려되었습니다.'}</p>
        ${!isApproved && reason ? `<p style="color: #dc2626;"><strong>반려 사유:</strong> ${escapeHtml(reason)}</p>` : ''}
        <a href="${escapeHtml(buildUrl('profile/verification'))}"
           style="display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; margin-top: 16px;">
          인증 현황 확인
        </a>
      </div>
    `,
    text: `${typeLabel} ${isApproved ? '승인 완료' : '반려'}${reason ? ` - 사유: ${reason}` : ''}`,
  })
}
