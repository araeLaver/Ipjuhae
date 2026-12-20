/** 계약 당일 체크 기록의 브라우저 저장 키 */
export const CONTRACT_DAY_KEY = 'ipjuhae_contract_day_checked_v1'

/**
 * 전월세 계약 당일 현장 체크시트 + 잔금일 대항력 타임라인 데이터 및 진행률 계산.
 */

export type ContractPhaseId = 'before_deposit' | 'signing' | 'balance_day' | 'after_move_in'

export interface ContractCheckItem {
  id: string
  phase: ContractPhaseId
  title: string
  detail: string
  critical: boolean
}

export interface ContractPhaseMeta {
  id: ContractPhaseId
  step: string
  title: string
  timing: string
}

export const CONTRACT_PHASES: ContractPhaseMeta[] = [
  {
    id: 'before_deposit',
    step: 'STEP 1',
    title: '계약금 입금 직전 (현장 필수 확인)',
    timing: '가계약금·계약금 송금 전',
  },
  {
    id: 'signing',
    step: 'STEP 2',
    title: '계약서 작성 · 특약 날인',
    timing: '부동산 사무실 계약 당일',
  },
  {
    id: 'balance_day',
    step: 'STEP 3',
    title: '잔금일 당일 (대항력 골든타임)',
    timing: '이사 · 잔금 송금 당일',
  },
  {
    id: 'after_move_in',
    step: 'STEP 4',
    title: '입주 익일 0시 이후 (보증금 방어 완료)',
    timing: '전입신고 다음 날 ~ 1개월 내',
  },
]

export const CONTRACT_CHECK_ITEMS: ContractCheckItem[] = [
  {
    id: 'registry-same-day',
    phase: 'before_deposit',
    title: '등기부등본 계약 당일 직접 재발급 확인',
    detail: '중개사가 미리 뽑아둔 과거 등기부 말고, 인터넷등기소에서 당일 발급해 갑구(압류·가압류·신탁)와 을구(근저당)를 확인합니다.',
    critical: true,
  },
  {
    id: 'owner-id-match',
    phase: 'before_deposit',
    title: '등기부 소유자 신분증 일치 확인 (대리인 시 위임장·인감증명서)',
    detail: '신분증 진위확인(정부24/1382)으로 소유자 본인 여부를 대조하고, 대리 계약이면 인감증명서 원본·위임장·소유자 통화를 확인합니다.',
    critical: true,
  },
  {
    id: 'building-ledger',
    phase: 'before_deposit',
    title: '건축물대장 용도 및 위반건축물 여부 확인',
    detail: '위반건축물(불법 증축·근린생활시설 불법 용도변경 등)이면 전세대출과 HUG 보증보험 가입이 거절될 수 있습니다.',
    critical: true,
  },
  {
    id: 'owner-account-transfer',
    phase: 'before_deposit',
    title: '계약금은 반드시 등기부상 소유자 본인 명의 계좌로 송금',
    detail: '가족·관리인·중개사 계좌가 아니라 등기부 소유자 명의 계좌로 이체하고 이체확인증을 보관합니다.',
    critical: true,
  },
  {
    id: 'clause-no-rights-change',
    phase: 'signing',
    title: '"잔금 익일 24시까지 권리변동 금지" 특약 삽입',
    detail: '전입신고 대항력은 다음 날 0시에 생기므로, 잔금일 당일 대출·근저당 설정을 막는 핵심 특약을 넣습니다.',
    critical: true,
  },
  {
    id: 'clause-tax-clearance',
    phase: 'signing',
    title: '임대인 국세·지방세 미납 없음 확인 (완납증명서·열람 동의)',
    detail: '미납 국세·지방세는 확정일자보다 우선 배당될 수 있으므로 계약 전 완납 확인 또는 열람 동의를 받습니다.',
    critical: true,
  },
  {
    id: 'clause-insurance-loan',
    phase: 'signing',
    title: '전세보증보험·전세대출 미승인 시 계약금 반환 특약',
    detail: '집주인 또는 목적물 하자로 대출·보증보험이 거절되면 계약 무효 및 계약금 전액 반환 조건을 명시합니다.',
    critical: true,
  },
  {
    id: 'clause-mortgage-prior',
    phase: 'signing',
    title: '근저당 말소 조건 및 다가구 선순위 보증금 총액 서면 기재',
    detail: '을구 근저당 잔금 동시 말소 조건이나 다가구 선순위 세입자 보증금 총액·확정일자 부여 현황을 확인합니다.',
    critical: false,
  },
  {
    id: 'balance-registry-recheck',
    phase: 'balance_day',
    title: '잔금 송금 10분 전 등기부등본 최종 재발급',
    detail: '계약일~잔금일 사이에 새로운 근저당·가압류·소유권 이전이 접수됐는지 송금 직전에 마지막으로 확인합니다.',
    critical: true,
  },
  {
    id: 'keys-and-receipt',
    phase: 'balance_day',
    title: '잔금 송금 완료 · 영수증 수령 · 열쇠/도어락 인수',
    detail: '잔금 이체 후 영수증을 받고, 실제 점유(이사·열쇠 인수)를 완료해야 대항력 요건이 충족됩니다.',
    critical: true,
  },
  {
    id: 'movein-and-fixed-date',
    phase: 'balance_day',
    title: '당일 전입신고 + 확정일자 완료 (주택임대차 신고)',
    detail: '잔금일 당일 주민센터 또는 정부24에서 전입신고와 확정일자를 완료합니다(전월세 신고 시 확정일자 자동 부여).',
    critical: true,
  },
  {
    id: 'defect-photos',
    phase: 'balance_day',
    title: '짐 들이기 전 집 내부 하자 사진·영상 촬영 및 공유',
    detail: '벽지·장판·창틀·누수 흔적·옵션 상태를 날짜가 남게 촬영해 퇴거 시 원상복구 분쟁을 예방합니다.',
    critical: false,
  },
  {
    id: 'next-day-registry',
    phase: 'after_move_in',
    title: '입주 다음 날(대항력 발생일) 등기부 변동 없음 최종 확인',
    detail: '전입신고 익일 0시부터 대항력이 생깁니다. 다음 날 등기부에 추가 근저당이 없는지 한 번 더 확인하면 완벽합니다.',
    critical: true,
  },
  {
    id: 'apply-guarantee-insurance',
    phase: 'after_move_in',
    title: '전세보증금반환보증(HUG·HF·SGI) 가입 신청',
    detail: '계약 기간의 절반이 지나기 전에 보증보험 가입을 신청해 만기 보증금 미반환 위험을 차단합니다.',
    critical: true,
  },
  {
    id: 'archive-documents',
    phase: 'after_move_in',
    title: '계약서·확정일자 필증·이체확인증·하자 사진 클라우드 백업',
    detail: '분쟁이나 보증보험 청구 시 즉시 제출할 수 있도록 모든 서류를 한 폴더에 보관합니다.',
    critical: false,
  },
]

export interface ChecklistProgress {
  total: number
  checked: number
  criticalTotal: number
  criticalChecked: number
  percent: number
}

export function summarizeChecklistProgress(checkedIds: ReadonlySet<string>): ChecklistProgress {
  const total = CONTRACT_CHECK_ITEMS.length
  const checked = CONTRACT_CHECK_ITEMS.filter((item) => checkedIds.has(item.id)).length
  const criticalItems = CONTRACT_CHECK_ITEMS.filter((item) => item.critical)
  const criticalTotal = criticalItems.length
  const criticalChecked = criticalItems.filter((item) => checkedIds.has(item.id)).length
  const percent = total > 0 ? Math.round((checked / total) * 100) : 0
  return { total, checked, criticalTotal, criticalChecked, percent }
}

export function buildChecklistSummaryText(checkedIds: ReadonlySet<string>): string {
  const progress = summarizeChecklistProgress(checkedIds)
  const lines = [
    `[입주해 전월세 계약 당일 체크시트] 진행률 ${progress.percent}% (${progress.checked}/${progress.total})`,
    '',
  ]
  for (const phase of CONTRACT_PHASES) {
    lines.push(`■ ${phase.step}. ${phase.title} (${phase.timing})`)
    const items = CONTRACT_CHECK_ITEMS.filter((item) => item.phase === phase.id)
    for (const item of items) {
      const mark = checkedIds.has(item.id) ? '[v]' : '[ ]'
      const tag = item.critical ? '(필수) ' : ''
      lines.push(`  ${mark} ${tag}${item.title}`)
    }
    lines.push('')
  }
  lines.push('무료 도구: https://www.ipjuhae.com/tools/contract-day')
  return lines.join('\n')
}
