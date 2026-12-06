/**
 * 임대차 재계약 5% 상한 · 계약갱신청구권 계산기 (주택임대차보호법 제7조 · 제7조의2)
 * 모든 금액 단위는 만원(KRW 10,000) 기준.
 */

export const STATUTORY_RENEWAL_CAP_PCT = 5
export const DEFAULT_CONVERSION_RATE_PCT = 4.5

export interface RenewalInput {
  currentDepositManwon: number
  currentMonthlyManwon: number
  proposedDepositManwon: number
  proposedMonthlyManwon: number
  conversionRatePct?: number
  /** 만기일 YYYY-MM-DD (선택) */
  expiryDate?: string
}

export interface RenewalWindow {
  expiryDate: string
  startDate: string
  endDate: string
  /** 기준일 대비 상태 */
  status: 'before_window' | 'open_now' | 'expired_or_implicit'
  daysUntilEnd: number
}

export interface RenewalResult {
  currentDepositManwon: number
  currentMonthlyManwon: number
  proposedDepositManwon: number
  proposedMonthlyManwon: number
  conversionRatePct: number
  /** 현재 계약을 보증금으로 환산한 총액 (만원) */
  currentEquivalentDepositManwon: number
  /** 집주인 제안안을 보증금으로 환산한 총액 (만원) */
  proposedEquivalentDepositManwon: number
  /** 5% 상한 기준 최대 환산보증금 (만원) */
  maxEquivalentDepositManwon: number
  /** 실질 인상률 (%) — 소수점 2자리 */
  effectiveIncreasePct: number
  /** 5% 상한 초과 여부 */
  isOverCap: boolean
  /** 보증금 유지 시 법정 5% 상한 내 최대 월세 (만원, 소수 1자리) */
  maxMonthlyAtCurrentDeposit: number
  /** 제안 보증금 기준 법정 5% 상한 내 최대 월세 (만원, 소수 1자리) */
  maxMonthlyAtProposedDeposit: number
  /** 현재 월세 유지 시 법정 5% 상한 내 최대 보증금 (만원) */
  maxDepositAtCurrentMonthly: number
  /** 초과 월 부담액 (만원/월, 초과 없으면 0) */
  excessMonthlyManwon: number
  /** 2년 재계약 기준 초과 총 부담액 (만원, 초과 없으면 0) */
  excessTwoYearManwon: number
  /** 계약갱신청구권 통보 기간 (만기일 입력 시) */
  renewalWindow: RenewalWindow | null
}

function clampNonNegative(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function formatIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function addMonthsSafe(date: Date, months: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth() + months, date.getDate())
  return result
}

export function computeRenewalWindow(
  expiryDate?: string,
  today: Date = new Date()
): RenewalWindow | null {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return null
  const [y, m, d] = expiryDate.split('-').map(Number)
  const expiry = new Date(y, m - 1, d)
  if (Number.isNaN(expiry.getTime())) return null

  const start = addMonthsSafe(expiry, -6)
  const end = addMonthsSafe(expiry, -2)
  const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const daysUntilEnd = Math.ceil((end.getTime() - todayMid.getTime()) / (1000 * 60 * 60 * 24))

  let status: RenewalWindow['status'] = 'open_now'
  if (todayMid < start) status = 'before_window'
  else if (todayMid > end) status = 'expired_or_implicit'

  return {
    expiryDate: formatIsoDate(expiry),
    startDate: formatIsoDate(start),
    endDate: formatIsoDate(end),
    status,
    daysUntilEnd,
  }
}

export function calculateRenewal5Pct(
  input: RenewalInput,
  today: Date = new Date()
): RenewalResult {
  const curDep = clampNonNegative(input.currentDepositManwon)
  const curRent = clampNonNegative(input.currentMonthlyManwon)
  const propDep = clampNonNegative(input.proposedDepositManwon)
  const propRent = clampNonNegative(input.proposedMonthlyManwon)
  const rate =
    input.conversionRatePct && input.conversionRatePct > 0
      ? Math.min(20, Math.max(0.5, input.conversionRatePct))
      : DEFAULT_CONVERSION_RATE_PCT

  // 월세 → 보증금 환산 계수: 12 / (rate / 100)
  const rentToDepositFactor = 12 / (rate / 100)
  const depositToMonthlyFactor = rate / 100 / 12

  const curEqDep = curDep + curRent * rentToDepositFactor
  const propEqDep = propDep + propRent * rentToDepositFactor
  const maxEqDep = curEqDep * (1 + STATUTORY_RENEWAL_CAP_PCT / 100)

  const effectiveIncreasePct =
    curEqDep > 0 ? round2(((propEqDep - curEqDep) / curEqDep) * 100) : 0
  const isOverCap = effectiveIncreasePct > STATUTORY_RENEWAL_CAP_PCT + 0.001

  const maxMonthlyAtCurrentDeposit = round1(
    Math.max(0, (maxEqDep - curDep) * depositToMonthlyFactor)
  )
  const maxMonthlyAtProposedDeposit = round1(
    Math.max(0, (maxEqDep - propDep) * depositToMonthlyFactor)
  )
  const maxDepositAtCurrentMonthly = Math.floor(
    Math.max(0, maxEqDep - curRent * rentToDepositFactor)
  )

  const excessEqDep = Math.max(0, propEqDep - maxEqDep)
  const excessMonthlyManwon = isOverCap ? round1(excessEqDep * depositToMonthlyFactor) : 0
  const excessTwoYearManwon = isOverCap ? Math.round(excessMonthlyManwon * 24) : 0

  return {
    currentDepositManwon: curDep,
    currentMonthlyManwon: curRent,
    proposedDepositManwon: propDep,
    proposedMonthlyManwon: propRent,
    conversionRatePct: rate,
    currentEquivalentDepositManwon: Math.round(curEqDep),
    proposedEquivalentDepositManwon: Math.round(propEqDep),
    maxEquivalentDepositManwon: Math.round(maxEqDep),
    effectiveIncreasePct,
    isOverCap,
    maxMonthlyAtCurrentDeposit,
    maxMonthlyAtProposedDeposit,
    maxDepositAtCurrentMonthly,
    excessMonthlyManwon,
    excessTwoYearManwon,
    renewalWindow: computeRenewalWindow(input.expiryDate, today),
  }
}

export function formatManwonSimple(manwon: number): string {
  const rounded = Math.round(manwon * 10) / 10
  if (rounded >= 10000) {
    const eok = Math.floor(rounded / 10000)
    const rem = Math.round((rounded % 10000) * 10) / 10
    return rem > 0 ? `${eok}억 ${rem.toLocaleString('ko-KR')}만 원` : `${eok}억 원`
  }
  return `${rounded.toLocaleString('ko-KR')}만 원`
}

export type RenewalMessageKind = 'exercise_right' | 'negotiate_cap' | 'implicit_terminate'

export function buildRenewalMessage(
  kind: RenewalMessageKind,
  result: RenewalResult
): string {
  const curSummary =
    result.currentMonthlyManwon > 0
      ? `보증금 ${formatManwonSimple(result.currentDepositManwon)} / 월세 ${formatManwonSimple(result.currentMonthlyManwon)}`
      : `전세 보증금 ${formatManwonSimple(result.currentDepositManwon)}`

  const capSummary =
    result.proposedMonthlyManwon > 0 || result.currentMonthlyManwon > 0
      ? `보증금 ${formatManwonSimple(result.proposedDepositManwon)} / 월세 ${formatManwonSimple(result.maxMonthlyAtProposedDeposit)}`
      : `전세 보증금 ${formatManwonSimple(result.maxDepositAtCurrentMonthly)}`

  if (kind === 'exercise_right') {
    return [
      '안녕하세요, 임대인님. 현재 거주 중인 임차인입니다.',
      '임대차 계약 만기가 다가와 주택임대차보호법상 계약갱신청구권을 행사하여 2년 재계약 의사를 정식으로 말씀드립니다.',
      `현재 조건(${curSummary})을 기준으로 법정 5% 상한 범위 내에서 원만히 협의하고 싶습니다.`,
      '확인 후 편하신 시간에 회신 부탁드립니다. 감사합니다.',
    ].join('\n\n')
  }

  if (kind === 'negotiate_cap') {
    return [
      '안녕하세요, 임대인님. 말씀해 주신 재계약 조건 잘 확인했습니다.',
      `이번 재계약은 계약갱신청구권을 행사하고자 하며, 주택임대차보호법 제7조(5% 증액 상한, 전환율 ${result.conversionRatePct}% 기준)로 계산해 보니 제안해 주신 조건은 약 ${result.effectiveIncreasePct}% 인상에 해당합니다.`,
      `법정 5% 상한 기준 최대 조건인 [${capSummary}] 범위 내에서 합의할 수 있을지 검토 부탁드립니다.`,
      '서로 부담 없이 잘 마무리되면 좋겠습니다. 확인 후 회신 부탁드립니다!',
    ].join('\n\n')
  }

  return [
    '안녕하세요, 임대인님. 현재 묵시적 갱신 상태로 거주 중인 임차인입니다.',
    '개인 사정으로 임대차 계약을 해지하고자 주택임대차보호법 제6조의2에 따라 오늘자로 해지 통보를 드립니다.',
    '법정 기준에 따라 본 통보가 도달한 날로부터 3개월 뒤 계약이 종료되므로, 일정 확인 및 보증금 반환 협의 부탁드립니다.',
    '문자(카톡) 확인 회신 한 번만 남겨주시면 감사하겠습니다.',
  ].join('\n\n')
}

export const RENEWAL_5PCT_JSONLD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      name: '입주해 임대차 재계약 5% 상한 · 계약갱신청구권 계산기',
      url: 'https://www.ipjuhae.com/tools/renewal-5pct',
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'Web',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
      description:
        '전세·월세·반전세 재계약 시 주택임대차보호법 5% 증액 상한 초과 여부와 계약갱신청구권 통보 기간을 무료로 계산하고 집주인에게 보낼 카톡 초안을 생성합니다.',
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: '전세에서 반전세로 바꿀 때도 5% 상한이 적용되나요?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '네. 계약갱신청구권 행사 시 보증금을 월세로 전환하는 경우에도 법정 전월세전환율 상한(기준금리+2%p)을 적용해 환산한 전체 인상률이 5%를 넘을 수 없습니다.',
          },
        },
        {
          '@type': 'Question',
          name: '계약갱신청구권은 언제까지 집주인에게 통보해야 하나요?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '임대차 계약 만기일 기준 6개월 전부터 2개월 전까지 통보해야 합니다. 문자나 카카오톡으로 발송한 뒤 집주인의 확인 회신을 남겨두는 것이 안전합니다.',
          },
        },
      ],
    },
  ],
}
