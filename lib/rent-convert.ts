/**
 * 전월세 전환율 · 반전세 적정 월세 · 월세→전세 환산 계산기.
 * 모든 금액 단위는 '만원' 기준이며, 서버 호출 없이 브라우저 로컬에서 계산한다.
 */

export type RentConvertMode = 'jeonse_to_monthly' | 'monthly_to_jeonse'

export const DEFAULT_LEGAL_CAP_RATE = 4.5
export const DEFAULT_LOAN_RATE = 3.8
export const MARKET_REFERENCE_RATES = [4.5, 5.0, 5.5, 6.0] as const

export interface JeonseToMonthlyInput {
  jeonseManwon: number
  targetDepositManwon: number
  conversionRatePct: number
  legalCapRatePct?: number
  loanRatePct?: number
}

export interface RateMonthlyRow {
  ratePct: number
  monthlyRentManwon: number
  annualRentManwon: number
}

export interface JeonseToMonthlyResult {
  convertedPrincipalManwon: number
  monthlyRentManwon: number
  annualRentManwon: number
  legalCapRatePct: number
  legalCapMonthlyManwon: number
  exceedsLegalCap: boolean
  monthlyExcessOverCapManwon: number
  loanRatePct: number
  loanMonthlyInterestManwon: number
  annualDiffVsLoanManwon: number
  cheaperOption: 'loan' | 'monthly' | 'same'
  depositRiskReductionManwon: number
  rateTable: RateMonthlyRow[]
}

export interface MonthlyToJeonseInput {
  currentDepositManwon: number
  monthlyRentManwon: number
  conversionRatePct: number
  loanRatePct?: number
}

export interface RateJeonseRow {
  ratePct: number
  equivalentJeonseManwon: number
}

export interface MonthlyToJeonseResult {
  impliedAdditionalDepositManwon: number
  equivalentJeonseManwon: number
  annualRentManwon: number
  loanRatePct: number
  loanMonthlyForAdditionalManwon: number
  annualDiffVsLoanManwon: number
  cheaperOption: 'loan' | 'monthly' | 'same'
  rateTable: RateJeonseRow[]
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function sanitizePositive(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0
  return value
}

export function convertJeonseToMonthly(input: JeonseToMonthlyInput): JeonseToMonthlyResult {
  const jeonse = sanitizePositive(input.jeonseManwon)
  const targetDeposit = sanitizePositive(input.targetDepositManwon)
  const rate = sanitizePositive(input.conversionRatePct)
  const legalCapRatePct = sanitizePositive(input.legalCapRatePct ?? DEFAULT_LEGAL_CAP_RATE)
  const loanRatePct = sanitizePositive(input.loanRatePct ?? DEFAULT_LOAN_RATE)

  const convertedPrincipalManwon = Math.max(0, jeonse - targetDeposit)
  const monthlyRentManwon = round1((convertedPrincipalManwon * (rate / 100)) / 12)
  const annualRentManwon = round1(monthlyRentManwon * 12)
  const legalCapMonthlyManwon = round1((convertedPrincipalManwon * (legalCapRatePct / 100)) / 12)
  const exceedsLegalCap = convertedPrincipalManwon > 0 && rate > legalCapRatePct
  const monthlyExcessOverCapManwon = exceedsLegalCap
    ? round1(monthlyRentManwon - legalCapMonthlyManwon)
    : 0

  const loanMonthlyInterestManwon = round1((convertedPrincipalManwon * (loanRatePct / 100)) / 12)
  const annualDiffVsLoanManwon = Math.round((monthlyRentManwon - loanMonthlyInterestManwon) * 12)
  const cheaperOption: 'loan' | 'monthly' | 'same' =
    annualDiffVsLoanManwon > 0 ? 'loan' : annualDiffVsLoanManwon < 0 ? 'monthly' : 'same'

  const rateTable: RateMonthlyRow[] = MARKET_REFERENCE_RATES.map((r) => {
    const monthly = round1((convertedPrincipalManwon * (r / 100)) / 12)
    return {
      ratePct: r,
      monthlyRentManwon: monthly,
      annualRentManwon: round1(monthly * 12),
    }
  })

  return {
    convertedPrincipalManwon,
    monthlyRentManwon,
    annualRentManwon,
    legalCapRatePct,
    legalCapMonthlyManwon,
    exceedsLegalCap,
    monthlyExcessOverCapManwon,
    loanRatePct,
    loanMonthlyInterestManwon,
    annualDiffVsLoanManwon,
    cheaperOption,
    depositRiskReductionManwon: convertedPrincipalManwon,
    rateTable,
  }
}

export function convertMonthlyToJeonse(input: MonthlyToJeonseInput): MonthlyToJeonseResult {
  const currentDeposit = sanitizePositive(input.currentDepositManwon)
  const monthlyRent = sanitizePositive(input.monthlyRentManwon)
  const rate = sanitizePositive(input.conversionRatePct)
  const loanRatePct = sanitizePositive(input.loanRatePct ?? DEFAULT_LOAN_RATE)

  const annualRentManwon = round1(monthlyRent * 12)
  const impliedAdditionalDepositManwon = rate > 0 ? Math.round((monthlyRent * 12) / (rate / 100)) : 0
  const equivalentJeonseManwon = currentDeposit + impliedAdditionalDepositManwon

  const loanMonthlyForAdditionalManwon = round1(
    (impliedAdditionalDepositManwon * (loanRatePct / 100)) / 12
  )
  const annualDiffVsLoanManwon = Math.round((monthlyRent - loanMonthlyForAdditionalManwon) * 12)
  const cheaperOption: 'loan' | 'monthly' | 'same' =
    annualDiffVsLoanManwon > 0 ? 'loan' : annualDiffVsLoanManwon < 0 ? 'monthly' : 'same'

  const rateTable: RateJeonseRow[] = MARKET_REFERENCE_RATES.map((r) => ({
    ratePct: r,
    equivalentJeonseManwon: currentDeposit + Math.round((monthlyRent * 12) / (r / 100)),
  }))

  return {
    impliedAdditionalDepositManwon,
    equivalentJeonseManwon,
    annualRentManwon,
    loanRatePct,
    loanMonthlyForAdditionalManwon,
    annualDiffVsLoanManwon,
    cheaperOption,
    rateTable,
  }
}

export function formatManwon(manwon: number): string {
  const safe = sanitizePositive(manwon)
  const eok = Math.floor(safe / 10000)
  const rest = round1(safe - eok * 10000)
  if (eok > 0 && rest > 0) {
    return `${eok}억 ${rest.toLocaleString('ko-KR')}만원`
  }
  if (eok > 0) {
    return `${eok}억원`
  }
  return `${rest.toLocaleString('ko-KR')}만원`
}

export function buildRentNegotiationMessage(params: {
  mode: RentConvertMode
  depositManwon: number
  monthlyRentManwon: number
  conversionRatePct: number
  equivalentJeonseManwon?: number
}): string {
  if (params.mode === 'jeonse_to_monthly') {
    return [
      '안녕하세요! 말씀해 주신 매물 긍정적으로 검토 중입니다.',
      `보증금 안전 범위를 고려해 보증금 ${formatManwon(params.depositManwon)} / 월세 ${formatManwon(params.monthlyRentManwon)} 조건(전월세 전환율 ${params.conversionRatePct}% 기준)으로 반전세 계약이 가능할지 임대인분께 여쭤봐 주실 수 있을까요?`,
      '조건 협의가 가능하면 등기부·특약 확인 후 바로 계약 진행하고 싶습니다. 감사합니다!',
    ].join('\n\n')
  }

  const jeonseText = formatManwon(params.equivalentJeonseManwon ?? params.depositManwon)
  return [
    '안녕하세요! 검토 중인 매물 조건 관련하여 문의드립니다.',
    `현재 보증금 ${formatManwon(params.depositManwon)} / 월세 ${formatManwon(params.monthlyRentManwon)} 조건을 전환율 ${params.conversionRatePct}% 기준으로 환산하면 전세 약 ${jeonseText} 수준으로 확인됩니다.`,
    '혹시 보증금을 조정하거나 전세·반전세 조건으로 협의할 수 있는 여지가 있을지 확인 부탁드립니다. 감사합니다!',
  ].join('\n\n')
}
