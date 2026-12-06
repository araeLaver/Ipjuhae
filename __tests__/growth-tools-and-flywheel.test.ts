import { describe, expect, it } from 'vitest'
import {
  buildRenewalMessage,
  calculateRenewal5Pct,
  computeRenewalWindow,
  RENEWAL_5PCT_JSONLD,
} from '@/lib/renewal-5pct'
import {
  buildMoveOutMessage,
  evaluateMoveOutDispute,
  MOVE_OUT_ITEMS,
  MOVE_OUT_JSONLD,
} from '@/lib/move-out'
import {
  BROKER_FEE_JSONLD,
  calculateBrokerFee,
  calculateRentTaxCredit,
} from '@/lib/broker-fee'
import { checkQuestionDraft } from '@/lib/check-next-actions'

describe('renewal-5pct calculator', () => {
  it('flags 10% jeonse hike as over the 5% statutory cap and calculates max deposit', () => {
    const res = calculateRenewal5Pct({
      currentDepositManwon: 30000,
      currentMonthlyManwon: 0,
      proposedDepositManwon: 33000,
      proposedMonthlyManwon: 0,
    })

    expect(res.effectiveIncreasePct).toBe(10)
    expect(res.isOverCap).toBe(true)
    expect(res.maxDepositAtCurrentMonthly).toBe(31500)
    expect(res.excessMonthlyManwon).toBeGreaterThan(0)
    expect(res.excessTwoYearManwon).toBeGreaterThan(0)
  })

  it('accepts jeonse-to-half-jeonse conversion within 5% cap', () => {
    // 2억 전세 5% 상한 = 2.1억. 보증금 1.5억으로 낮추면 차액 6,000만원 × 4.5% / 12 = 월 22.5만원
    const res = calculateRenewal5Pct({
      currentDepositManwon: 20000,
      currentMonthlyManwon: 0,
      proposedDepositManwon: 15000,
      proposedMonthlyManwon: 22.5,
      conversionRatePct: 4.5,
    })

    expect(res.isOverCap).toBe(false)
    expect(res.effectiveIncreasePct).toBe(5)
    expect(res.maxMonthlyAtProposedDeposit).toBe(22.5)
  })

  it('computes 6-to-2 month renewal notice window statuses accurately', () => {
    const today = new Date(2026, 11, 6) // 2026-12-06
    const open = computeRenewalWindow('2027-04-01', today)
    expect(open?.status).toBe('open_now')
    expect(open?.startDate).toBe('2026-10-01')
    expect(open?.endDate).toBe('2027-02-01')

    const before = computeRenewalWindow('2027-10-01', today)
    expect(before?.status).toBe('before_window')

    const past = computeRenewalWindow('2027-01-15', today)
    expect(past?.status).toBe('expired_or_implicit')
  })

  it('builds all 3 Korean KakaoTalk message drafts and JSON-LD', () => {
    const res = calculateRenewal5Pct({
      currentDepositManwon: 30000,
      currentMonthlyManwon: 0,
      proposedDepositManwon: 33000,
      proposedMonthlyManwon: 0,
    })
    expect(buildRenewalMessage('exercise_right', res)).toContain('계약갱신청구권')
    expect(buildRenewalMessage('negotiate_cap', res)).toContain('10%')
    expect(buildRenewalMessage('implicit_terminate', res)).toContain('3개월')
    expect(RENEWAL_5PCT_JSONLD['@graph']).toHaveLength(2)
  })
})

describe('move-out dispute evaluator', () => {
  it('assigns 0% tenant share when only landlord normal-wear items are selected', () => {
    const res = evaluateMoveOutDispute(
      ['wallpaper_sun_fade', 'furniture_floor_dent', 'boiler_ac_aging'],
      2,
      60
    )

    expect(MOVE_OUT_ITEMS.length).toBe(15)
    expect(res.landlordCount).toBe(3)
    expect(res.tenantDepreciatedCount).toBe(0)
    expect(res.depreciatedSharePct).toBe(0)
    expect(res.estimatedFairShareManwon).toBe(0)
    expect(res.potentialSavingManwon).toBe(60)
  })

  it('applies useful-life depreciation when tenant-fault wallpaper item is selected', () => {
    // 벽지 내용연수 5년, 3년 거주 -> 잔존가치 40%
    const res = evaluateMoveOutDispute(['pet_or_smoke_wallpaper'], 3, 100)
    expect(res.tenantDepreciatedCount).toBe(1)
    expect(res.depreciatedSharePct).toBe(40)
    expect(res.estimatedFairShareManwon).toBe(40)
    expect(res.potentialSavingManwon).toBe(60)
  })

  it('builds all 3 move-out KakaoTalk drafts and JSON-LD', () => {
    const res = evaluateMoveOutDispute(['wallpaper_sun_fade'], 2, 50)
    expect(buildMoveOutMessage('reject_normal_wear', res)).toContain('통상손모')
    expect(buildMoveOutMessage('propose_depreciation', res)).toContain('감가상각')
    expect(buildMoveOutMessage('request_deposit', res)).toContain('임차권등기명령')
    expect(MOVE_OUT_JSONLD['@graph']).toHaveLength(2)
  })
})

describe('broker-fee & rent tax credit calculator', () => {
  it('applies x70 low-rent reduction rule under 50M KRW and respects 200K KRW cap', () => {
    // 보증금 1,000만 + 월세 35만 -> ×100 = 4,500만 (<5,000만) -> ×70 = 3,450만 × 0.5% = 17.25만
    const res = calculateBrokerFee({
      dealType: 'house_lease',
      depositOrPriceManwon: 1000,
      monthlyRentManwon: 35,
      taxRegime: 'simplified_no_vat',
    })

    expect(res.appliedLowRentRule70).toBe(true)
    expect(res.transactionAmountManwon).toBe(3450)
    expect(res.maxRatePct).toBe(0.5)
    expect(res.maxFeeBeforeVatManwon).toBe(17.25)
    expect(res.vatManwon).toBe(0)
    expect(res.totalMaxFeeManwon).toBe(17.25)
  })

  it('calculates standard lease fee with 10% VAT and detects over-cap quote', () => {
    // 2억 전세 -> 0.3% = 60만 + 부가세 6만 = 66만
    const res = calculateBrokerFee({
      dealType: 'house_lease',
      depositOrPriceManwon: 20000,
      monthlyRentManwon: 0,
      taxRegime: 'general_vat_10',
      quotedFeeManwon: 80,
    })

    expect(res.appliedLowRentRule70).toBe(false)
    expect(res.maxFeeBeforeVatManwon).toBe(60)
    expect(res.vatManwon).toBe(6)
    expect(res.totalMaxFeeManwon).toBe(66)
    expect(res.quotedComparison?.isOverCap).toBe(true)
    expect(res.quotedComparison?.excessManwon).toBe(14)
  })

  it('calculates officetel lease (0.4%) and house sale tiers cleanly', () => {
    const off = calculateBrokerFee({
      dealType: 'officetel_lease',
      depositOrPriceManwon: 10000,
      monthlyRentManwon: 0,
      taxRegime: 'general_vat_10',
    })
    expect(off.maxRatePct).toBe(0.4)
    expect(off.totalMaxFeeManwon).toBe(44)

    const sale = calculateBrokerFee({
      dealType: 'house_sale',
      depositOrPriceManwon: 50000,
      monthlyRentManwon: 0,
      taxRegime: 'simplified_no_vat',
    })
    expect(sale.maxRatePct).toBe(0.4)
    expect(sale.totalMaxFeeManwon).toBe(200)
    expect(BROKER_FEE_JSONLD['@graph']).toHaveLength(2)
  })

  it('computes monthly rent year-end tax credit tiers accurately', () => {
    // 총급여 5,000만 (17%), 월세 70만 -> 연 840만 × 17% = 142.8만
    const low = calculateRentTaxCredit(70, 5000)
    expect(low.eligible).toBe(true)
    expect(low.creditRatePct).toBe(17)
    expect(low.estimatedRefundManwon).toBe(142.8)

    // 총급여 7,000만 (15%), 월세 100만 -> 연 1,200만 (한도 1,000만) × 15% = 150만
    const mid = calculateRentTaxCredit(100, 7000)
    expect(mid.eligible).toBe(true)
    expect(mid.recognizedRentManwon).toBe(1000)
    expect(mid.creditRatePct).toBe(15)
    expect(mid.estimatedRefundManwon).toBe(150)

    // 총급여 9,000만 -> 대상 외
    const high = calculateRentTaxCredit(80, 9000)
    expect(high.eligible).toBe(false)
    expect(high.estimatedRefundManwon).toBe(0)
  })
})

describe('tool-to-community flywheel drafts', () => {
  it('generates privacy-safe anonymous drafts for all 4 tool hash links', () => {
    for (const key of ['renewal-5pct', 'move-out', 'broker-fee', 'rent-convert']) {
      const draft = checkQuestionDraft(`#ask=tool-${key}`)
      expect(draft).not.toBeNull()
      expect(draft?.body).toContain('개인정보는 적지 않겠습니다')
    }
    expect(checkQuestionDraft('#ask=tool-unknown')).toBeNull()
  })
})
