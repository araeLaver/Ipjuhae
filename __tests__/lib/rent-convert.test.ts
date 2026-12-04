import { describe, it, expect } from 'vitest'
import {
  buildRentNegotiationMessage,
  convertJeonseToMonthly,
  convertMonthlyToJeonse,
  formatManwon,
} from '@/lib/rent-convert'
import { RENT_CONVERT_JSONLD } from '@/lib/seo-jsonld'

describe('rent-convert engine', () => {
  it('converts jeonse to half-jeonse monthly rent accurately and detects legal cap excess', () => {
    const withinCap = convertJeonseToMonthly({
      jeonseManwon: 30000,
      targetDepositManwon: 10000,
      conversionRatePct: 4.5,
      legalCapRatePct: 4.5,
      loanRatePct: 3.8,
    })

    expect(withinCap.convertedPrincipalManwon).toBe(20000)
    expect(withinCap.monthlyRentManwon).toBe(75)
    expect(withinCap.annualRentManwon).toBe(900)
    expect(withinCap.exceedsLegalCap).toBe(false)
    expect(withinCap.cheaperOption).toBe('loan')
    expect(withinCap.depositRiskReductionManwon).toBe(20000)
    expect(withinCap.rateTable).toHaveLength(4)

    const overCap = convertJeonseToMonthly({
      jeonseManwon: 30000,
      targetDepositManwon: 10000,
      conversionRatePct: 6.0,
      legalCapRatePct: 4.5,
      loanRatePct: 7.0,
    })
    expect(overCap.monthlyRentManwon).toBe(100)
    expect(overCap.legalCapMonthlyManwon).toBe(75)
    expect(overCap.exceedsLegalCap).toBe(true)
    expect(overCap.monthlyExcessOverCapManwon).toBe(25)
    expect(overCap.cheaperOption).toBe('monthly')
  })

  it('converts monthly rent to equivalent jeonse deposit accurately', () => {
    const result = convertMonthlyToJeonse({
      currentDepositManwon: 5000,
      monthlyRentManwon: 80,
      conversionRatePct: 4.8,
      loanRatePct: 3.8,
    })

    expect(result.annualRentManwon).toBe(960)
    expect(result.impliedAdditionalDepositManwon).toBe(20000)
    expect(result.equivalentJeonseManwon).toBe(25000)
    expect(result.cheaperOption).toBe('loan')
    expect(result.rateTable).toHaveLength(4)
  })

  it('formats Korean manwon amounts and generates polite negotiation drafts', () => {
    expect(formatManwon(30000)).toBe('3억원')
    expect(formatManwon(22000)).toBe('2억 2,000만원')
    expect(formatManwon(75.5)).toBe('75.5만원')

    const msg = buildRentNegotiationMessage({
      mode: 'jeonse_to_monthly',
      depositManwon: 10000,
      monthlyRentManwon: 75,
      conversionRatePct: 4.5,
    })
    expect(msg).toContain('보증금 1억원 / 월세 75만원')
    expect(msg).toContain('4.5%')
  })

  it('exports valid WebApplication + FAQPage JSON-LD for /tools/rent-convert', () => {
    expect(RENT_CONVERT_JSONLD['@context']).toBe('https://schema.org')
    expect(RENT_CONVERT_JSONLD['@graph']).toHaveLength(2)
    const [webApp, faqPage] = RENT_CONVERT_JSONLD['@graph']
    expect(webApp['@type']).toBe('WebApplication')
    expect(webApp.url).toBe('https://www.ipjuhae.com/tools/rent-convert')
    expect(faqPage['@type']).toBe('FAQPage')
    expect(faqPage.mainEntity?.length ?? 0).toBeGreaterThanOrEqual(3)
  })
})
