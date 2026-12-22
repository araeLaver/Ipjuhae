import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  BROKER_PILOT_JSONLD,
  BROKER_PILOT_REGIONS,
  formatBrokerWaitlistName,
  validateBrokerPilotInput,
} from '@/lib/broker-pilot'

describe('broker pilot validation & formatting', () => {
  it('accepts valid Seongnam broker pilot submission and formats waitlist name within 50 chars', () => {
    const res = validateBrokerPilotInput({
      officeName: '판교안심공인중개사사무소',
      region: BROKER_PILOT_REGIONS[1],
      phone: '010-1234-5678',
      email: 'Office@Example.COM ',
      consent: true,
      nonBrokerageAck: true,
    })

    expect(res.valid).toBe(true)
    expect(res.errors).toEqual({})
    expect(res.normalizedPhone).toBe('01012345678')
    expect(res.normalizedEmail).toBe('office@example.com')
    expect(res.formattedName).toBe('[판교] 판교안심공인중개사사무소')
    expect(res.formattedName.length).toBeLessThanOrEqual(50)
  })

  it('truncates long formatted waitlist name cleanly to 50 chars', () => {
    const formatted = formatBrokerWaitlistName(
      BROKER_PILOT_REGIONS[0],
      '가'.repeat(60)
    )
    expect(formatted.startsWith('[분당] ')).toBe(true)
    expect(formatted.length).toBe(50)
  })

  it('rejects missing consent, nonBrokerageAck, invalid phone, invalid email, and short office name', () => {
    const res = validateBrokerPilotInput({
      officeName: '가',
      region: '없는지역',
      phone: '02-123-4567',
      email: 'not-an-email',
      consent: false,
      nonBrokerageAck: false,
    })

    expect(res.valid).toBe(false)
    expect(res.errors.officeName).toBeDefined()
    expect(res.errors.region).toBeDefined()
    expect(res.errors.phone).toBeDefined()
    expect(res.errors.email).toBeDefined()
    expect(res.errors.consent).toBeDefined()
    expect(res.errors.nonBrokerageAck).toBeDefined()
  })

  it('provides Service + FAQPage JSON-LD for SEO', () => {
    expect(BROKER_PILOT_JSONLD['@graph']).toHaveLength(2)
    expect(BROKER_PILOT_JSONLD['@graph'][0]['@type']).toBe('Service')
    expect(BROKER_PILOT_JSONLD['@graph'][1]['@type']).toBe('FAQPage')
  })
})

describe('5 legal compliance disclosures regression guard', () => {
  const root = process.cwd()
  const termsSrc = fs.readFileSync(path.join(root, 'app/terms/page.tsx'), 'utf8')
  const privacySrc = fs.readFileSync(path.join(root, 'app/privacy/page.tsx'), 'utf8')
  const consentSrc = fs.readFileSync(path.join(root, 'components/auth/terms-consent.tsx'), 'utf8')

  it('removes legacy brand name and dangerous brokerage liability wording from /terms', () => {
    expect(termsSrc).not.toContain('렌트미')
    expect(termsSrc).not.toContain('중개자로서의 책임')
  })

  it('explicitly states all 5 legal pillars in /terms', () => {
    expect(termsSrc).toContain('공인중개사법')
    expect(termsSrc).toContain('신용정보법')
    expect(termsSrc).toContain('DATA SCORE')
    expect(termsSrc).toContain('개인정보보호법')
    expect(termsSrc).toContain('주민등록번호')
    expect(termsSrc).toContain('정정본')
    expect(termsSrc).toContain('열람자 통지')
    expect(termsSrc).toContain('거래증명')
  })

  it('removes personal credit rating collection claims and specifies minimum disclosure in /privacy', () => {
    expect(privacySrc).not.toContain('신용 인증')
    expect(privacySrc).not.toContain('신용 등급')
    expect(privacySrc).toContain('개인신용평가는 수행하지 않습니다')
    expect(privacySrc).toContain('주민등록번호')
    expect(privacySrc).toContain('AES-256-GCM')
    expect(privacySrc).toContain('공인중개사무소 파일럿')
  })

  it('displays non-brokerage & non-credit-scoring summary in signup TermsConsent', () => {
    expect(consentSrc).toContain('부동산 중개')
    expect(consentSrc).toContain('개인신용평가')
    expect(consentSrc).toContain('주민등록번호')
  })

  it('uses accurate patent-pending wording on /broker (Korean Patent Act Art. 224)', () => {
    const brokerPageSrc = fs.readFileSync(path.join(root, 'app/broker/page.tsx'), 'utf8')
    const brokerFormSrc = fs.readFileSync(path.join(root, 'components/broker/broker-pilot-form.tsx'), 'utf8')
    expect(brokerPageSrc).toContain('특허 출원 중 · 제10-2026-0126389호')
    expect(brokerPageSrc).not.toContain('특허 출원 완료')
    expect(brokerPageSrc).not.toContain('특허 등록')
    expect(brokerPageSrc).not.toContain('특허 검증카드')
    expect(brokerFormSrc).not.toContain('특허 검증카드')
    expect(brokerFormSrc).toContain('ipjuhae.official@gmail.com')
    expect(brokerFormSrc).not.toMatch(/tel:010/)
    expect(brokerPageSrc).not.toMatch(/tel:010/)
  })

  it('does not claim unbuilt registry monitoring or timed promises on /broker', () => {
    const brokerPageSrc = fs.readFileSync(path.join(root, 'app/broker/page.tsx'), 'utf8')
    // 등기부 자동 조회·변동 감지는 아직 없다 (components/tools/registry-alert-cta.tsx)
    expect(brokerPageSrc).not.toContain('차단(403)')
    expect(brokerPageSrc).not.toContain('롤백')
    expect(brokerPageSrc).not.toContain('근저당 변동 시 즉시 차단')
    expect(brokerPageSrc).not.toMatch(/\d+초/)
    expect(brokerPageSrc).not.toContain('1분 만에')
    expect(brokerPageSrc).toContain('근저당 변동 감지·자동 차단은 준비 중')
  })

  it('lists processors and overseas transfer in /privacy without guessing unknown fields', () => {
    expect(privacySrc).toContain('개인정보 처리 위탁 및 국외 이전')
    expect(privacySrc).toContain('일본(도쿄 리전)')
    for (const vendor of ['Fly.io', 'Neon', 'Resend', 'OpenAI', 'Stripe']) {
      expect(privacySrc).toContain(vendor)
    }
    expect(privacySrc).toContain('결제 기능 운영 전')
    expect(privacySrc).toContain('싱가포르')
    expect(privacySrc).not.toContain('[확인 필요]')
    expect(privacySrc).toContain('날짜를 넘어 같은 사람을 추적하지 않습니다')
  })
})
