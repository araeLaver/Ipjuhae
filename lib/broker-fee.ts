/**
 * 부동산 복비(중개보수) 법정 상한 계산기 & 월세 세액공제 예상 환급액 계산기
 * 기준: 공인중개사법 시행규칙 주택 중개보수 상한요율(수도권 표준) + 조세특례제한법 월세 세액공제(연 1,000만원 한도)
 */

export type PropertyDealType = 'house_lease' | 'house_sale' | 'officetel_lease'
export type TaxRegime = 'general_vat_10' | 'simplified_no_vat'

export interface BrokerFeeInput {
  dealType: PropertyDealType
  /** 보증금 또는 매매가 (만원) */
  depositOrPriceManwon: number
  /** 월세 (만원, 매매 시 0) */
  monthlyRentManwon: number
  taxRegime: TaxRegime
  /** 중개사가 요구한 복비 (만원, 선택) */
  quotedFeeManwon?: number
}

export interface BrokerFeeResult {
  dealType: PropertyDealType
  /** 환산거래금액 (만원) */
  transactionAmountManwon: number
  /** 5천만 원 미만 ×70 예외 룰 적용 여부 */
  appliedLowRentRule70: boolean
  /** 법정 상한 요율 (%) */
  maxRatePct: number
  /** 구간 한도액 (만원, 없으면 null) */
  capLimitManwon: number | null
  /** 부가세 제외 법정 상한 중개보수 (만원) */
  maxFeeBeforeVatManwon: number
  /** 부가세 (만원) */
  vatManwon: number
  /** 부가세 포함 최대 지급액 (만원) */
  totalMaxFeeManwon: number
  /** 요구액 초과 판정 (요구액 입력 시) */
  quotedComparison: {
    quotedFeeManwon: number
    isOverCap: boolean
    excessManwon: number
  } | null
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function calculateBrokerFee(input: BrokerFeeInput): BrokerFeeResult {
  const base = Math.max(0, Number.isFinite(input.depositOrPriceManwon) ? input.depositOrPriceManwon : 0)
  const rent =
    input.dealType === 'house_sale'
      ? 0
      : Math.max(0, Number.isFinite(input.monthlyRentManwon) ? input.monthlyRentManwon : 0)

  let transactionAmountManwon = base
  let appliedLowRentRule70 = false

  if (input.dealType !== 'house_sale') {
    const standard = base + rent * 100
    if (standard < 5000 && rent > 0) {
      transactionAmountManwon = base + rent * 70
      appliedLowRentRule70 = true
    } else {
      transactionAmountManwon = standard
    }
  }

  let maxRatePct = 0.4
  let capLimitManwon: number | null = null

  if (input.dealType === 'house_lease') {
    if (transactionAmountManwon < 5000) {
      maxRatePct = 0.5
      capLimitManwon = 20
    } else if (transactionAmountManwon < 10000) {
      maxRatePct = 0.4
      capLimitManwon = 30
    } else if (transactionAmountManwon < 60000) {
      maxRatePct = 0.3
    } else if (transactionAmountManwon < 120000) {
      maxRatePct = 0.4
    } else if (transactionAmountManwon < 150000) {
      maxRatePct = 0.5
    } else {
      maxRatePct = 0.6
    }
  } else if (input.dealType === 'house_sale') {
    if (transactionAmountManwon < 5000) {
      maxRatePct = 0.6
      capLimitManwon = 25
    } else if (transactionAmountManwon < 20000) {
      maxRatePct = 0.5
      capLimitManwon = 80
    } else if (transactionAmountManwon < 90000) {
      maxRatePct = 0.4
    } else if (transactionAmountManwon < 120000) {
      maxRatePct = 0.5
    } else if (transactionAmountManwon < 150000) {
      maxRatePct = 0.6
    } else {
      maxRatePct = 0.7
    }
  } else {
    // 주거용 오피스텔 임대차 (전용 85㎡ 이하, 상하수도·주방·욕실 구비)
    maxRatePct = 0.4
  }

  const rawFee = (transactionAmountManwon * maxRatePct) / 100
  const maxFeeBeforeVatManwon = round2(
    capLimitManwon !== null ? Math.min(rawFee, capLimitManwon) : rawFee
  )
  const vatManwon =
    input.taxRegime === 'general_vat_10' ? round2(maxFeeBeforeVatManwon * 0.1) : 0
  const totalMaxFeeManwon = round2(maxFeeBeforeVatManwon + vatManwon)

  let quotedComparison: BrokerFeeResult['quotedComparison'] = null
  if (
    typeof input.quotedFeeManwon === 'number' &&
    Number.isFinite(input.quotedFeeManwon) &&
    input.quotedFeeManwon > 0
  ) {
    const excess = round2(Math.max(0, input.quotedFeeManwon - totalMaxFeeManwon))
    quotedComparison = {
      quotedFeeManwon: input.quotedFeeManwon,
      isOverCap: excess > 0.01,
      excessManwon: excess,
    }
  }

  return {
    dealType: input.dealType,
    transactionAmountManwon,
    appliedLowRentRule70,
    maxRatePct,
    capLimitManwon,
    maxFeeBeforeVatManwon,
    vatManwon,
    totalMaxFeeManwon,
    quotedComparison,
  }
}

export interface RentTaxCreditResult {
  eligible: boolean
  annualRentManwon: number
  recognizedRentManwon: number
  creditRatePct: number
  estimatedRefundManwon: number
  note: string
}

/**
 * 무주택 세대주 근로소득자 월세 세액공제 예상 환급액 계산 (2024~2026 세법: 총급여 8,000만 이하, 연 1,000만 한도)
 */
export function calculateRentTaxCredit(
  monthlyRentManwon: number,
  annualSalaryManwon: number
): RentTaxCreditResult {
  const rent = Math.max(0, Number.isFinite(monthlyRentManwon) ? monthlyRentManwon : 0)
  const salary = Math.max(0, Number.isFinite(annualSalaryManwon) ? annualSalaryManwon : 0)
  const annualRentManwon = round2(rent * 12)
  const recognizedRentManwon = Math.min(1000, annualRentManwon)

  if (rent <= 0) {
    return {
      eligible: false,
      annualRentManwon: 0,
      recognizedRentManwon: 0,
      creditRatePct: 0,
      estimatedRefundManwon: 0,
      note: '월세 금액을 입력하면 연말정산 예상 환급액을 계산합니다.',
    }
  }

  if (salary > 8000) {
    return {
      eligible: false,
      annualRentManwon,
      recognizedRentManwon: 0,
      creditRatePct: 0,
      estimatedRefundManwon: 0,
      note: '총급여 8,000만 원 초과는 월세 세액공제 대상에서 제외됩니다. 대신 홈택스 월세 현금영수증 소득공제를 활용하세요.',
    }
  }

  const creditRatePct = salary <= 5500 ? 17 : 15
  const estimatedRefundManwon = round2((recognizedRentManwon * creditRatePct) / 100)

  return {
    eligible: true,
    annualRentManwon,
    recognizedRentManwon,
    creditRatePct,
    estimatedRefundManwon,
    note: `총급여 ${salary <= 5500 ? '5,500만 원 이하(17%)' : '5,500만~8,000만 원 이하(15%)'} 기준, 연간 월세 1,000만 원 한도 적용(국민주택규모 85㎡ 이하 또는 기준시가 4억 이하·전입신고 필수).`,
  }
}

export const BROKER_FEE_JSONLD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      name: '입주해 부동산 복비(중개보수) 상한 · 월세 연말정산 환급 계산기',
      url: 'https://www.ipjuhae.com/tools/broker-fee',
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'Web',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
      description:
        '전세·월세·매매·오피스텔 법정 중개보수 상한(5천만 원 미만 ×70 예외 룰·부가세 포함)과 월세 연말정산 세액공제 환급액을 가입 없이 3초 만에 계산합니다.',
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: '월세 환산보증금이 5천만 원 미만이면 복비가 줄어드나요?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '네. 보증금+(월세×100)이 5,000만 원 미만이면 법정 규칙에 따라 보증금+(월세×70)으로 다시 계산해 중개보수 상한을 산정합니다.',
          },
        },
        {
          '@type': 'Question',
          name: '간이과세자 중개사무소에도 부가세 10%를 내야 하나요?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '일반과세자는 부가세 10%를 별도 청구할 수 있지만, 간이과세자(특히 부가세 납부면제 대상)에게 10%를 일괄 청구하는 것은 부당할 수 있으므로 사업자 유형과 현금영수증을 꼭 확인하세요.',
          },
        },
      ],
    },
  ],
}
