/**
 * 퇴실 원상복구 분쟁 판정기 & 부당 수리비 대응 카톡 생성기
 * 국토교통부·주택임대차분쟁조정위원회 통상손모(자연 노후) 원칙 및 내용연수 감가상각 참고 기준.
 */

export type MoveOutCategory = 'wallpaper' | 'floor' | 'facility' | 'cleaning'

export type ResponsibilityVerdict = 'landlord' | 'tenant_depreciated' | 'check_special_term'

export interface MoveOutDisputeItem {
  id: string
  category: MoveOutCategory
  title: string
  verdict: ResponsibilityVerdict
  /** 내용연수 (년) — 임차인 과실이라도 잔존가치만 배상 참고 */
  usefulLifeYears?: number
  summary: string
  legalBasis: string
}

export const MOVE_OUT_CATEGORY_LABELS: Record<MoveOutCategory, string> = {
  wallpaper: '벽지 · 도배 · 못 자국',
  floor: '바닥 · 장판 · 창호',
  facility: '보일러 · 가전 · 설비',
  cleaning: '청소비 · 보증금 반환',
}

export const MOVE_OUT_ITEMS: readonly MoveOutDisputeItem[] = [
  {
    id: 'wallpaper_sun_fade',
    category: 'wallpaper',
    title: '햇빛 변색 · 가구 뒤 벽지 변색',
    verdict: 'landlord',
    usefulLifeYears: 5,
    summary: '정상적인 거주로 생긴 변색(통상손모)은 임대인 부담이 원칙입니다.',
    legalBasis: '민법상 통상손모(자연 노후)는 임대료에 이미 포함된 것으로 판단',
  },
  {
    id: 'small_nail_holes',
    category: 'wallpaper',
    title: '시계·액자용 작은 못·압정 자국',
    verdict: 'landlord',
    usefulLifeYears: 5,
    summary: '통상적 생활을 위한 소규모 압정·못 자국은 원상복구 청구 대상이 아닌 경우가 많습니다.',
    legalBasis: '주택임대차분쟁조정위 조정사례 — 통상 사용 범위 내 경미한 흔적',
  },
  {
    id: 'condensation_mold',
    category: 'wallpaper',
    title: '결로·누수로 생긴 벽지 곰팡이',
    verdict: 'landlord',
    usefulLifeYears: 5,
    summary: '건물 단열 불량·누수 등 구조적 원인이라면 임대인의 수선 의무 영역입니다.',
    legalBasis: '민법 제623조 임대인의 목적물 유지·수선 의무 (단, 환기 미이행 고의 방치는 분쟁 소지)',
  },
  {
    id: 'pet_or_smoke_wallpaper',
    category: 'wallpaper',
    title: '반려동물 벽지 훼손 · 실내 흡연 황변 · 낙서',
    verdict: 'tenant_depreciated',
    usefulLifeYears: 5,
    summary: '임차인 귀책이지만 신품 교체 전액이 아니라 훼손 면적과 경과 연수(감가상각)를 반영해 분담합니다.',
    legalBasis: '벽지 내용연수 약 5년 기준 잔존가치 비율 및 부분 보수 원칙 참고',
  },
  {
    id: 'heavy_tv_wall_mount',
    category: 'wallpaper',
    title: '사전 동의 없는 벽걸이 TV 대형 타공',
    verdict: 'tenant_depreciated',
    usefulLifeYears: 5,
    summary: '임대인 동의 없이 콘크리트·타일에 큰 구멍을 뚫은 경우 원상복구 비용이 인정될 수 있습니다.',
    legalBasis: '통상 사용 범위를 초과한 구조적 변경 · 사전 동의 문자 유무가 핵심',
  },
  {
    id: 'furniture_floor_dent',
    category: 'floor',
    title: '침대·책상 등 가구 무게로 인한 장판 눌림',
    verdict: 'landlord',
    usefulLifeYears: 6,
    summary: '일반적인 가구 배치로 생긴 눌림 자국은 통상손모로 임차인 배상 책임이 없습니다.',
    legalBasis: '일상적 주거 활동에 수반되는 자연 마모(통상손모)',
  },
  {
    id: 'floor_rip_or_burn',
    category: 'floor',
    title: '장판 찢어짐 · 담배/다리미 그을림 · 강화마루 심한 찍힘',
    verdict: 'tenant_depreciated',
    usefulLifeYears: 6,
    summary: '임차인 과실이 인정되더라도 전체 교체가 아닌 훼손 구역·잔존가치 기준으로 협의합니다.',
    legalBasis: '장판·바닥재 내용연수 약 6년 기준 감가상각 적용 참고',
  },
  {
    id: 'window_screen_wear',
    category: 'floor',
    title: '노후로 삭은 방충망 · 실리콘 갈라짐',
    verdict: 'landlord',
    summary: '시간 경과에 따른 노후 소모는 임대인 유지보수 책임입니다.',
    legalBasis: '민법 제623조 임대인 수선 의무',
  },
  {
    id: 'boiler_ac_aging',
    category: 'facility',
    title: '보일러·에어컨·옵션 냉장고 노후 고장',
    verdict: 'landlord',
    summary: '임차인 과실 없이 노후로 발생한 주요 설비·옵션 고장은 임대인이 수리합니다.',
    legalBasis: '주요 설비(보일러·배관·옵션가전)는 임대인의 사용·수익 상태 유지 의무',
  },
  {
    id: 'bulbs_batteries',
    category: 'facility',
    title: '형광등·도어락 건전지·샤워기 호스 등 소모품',
    verdict: 'tenant_depreciated',
    usefulLifeYears: 2,
    summary: '소액으로 쉽게 교체 가능한 일반 소모품은 임차인이 교체하는 것이 일반적입니다.',
    legalBasis: '대법원 판례상 별도 비용이 크게 들지 않는 사소한 소모품 관리',
  },
  {
    id: 'broken_glass_door',
    category: 'facility',
    title: '부주의로 파손된 유리창 · 방문 · 변기',
    verdict: 'tenant_depreciated',
    usefulLifeYears: 10,
    summary: '임차인의 명백한 부주의 파손은 실비 수리 책임이 인정됩니다 (견적서·영수증 필수 확인).',
    legalBasis: '민법 제374조 선관주의 의무 위반 · 실제 수리 영수증 근거 정산',
  },
  {
    id: 'cleaning_fee_no_clause',
    category: 'cleaning',
    title: '계약서 특약 없는 퇴실 청소비 15~30만 원 일방 공제',
    verdict: 'check_special_term',
    summary: '계약서에 청소비 특약이 없고 통상 수준으로 청소했다면 일방 공제를 거절할 수 있습니다.',
    legalBasis: '특약에 금액·부담 주체가 명시된 경우에만 약정 효력 검토 (입주 당시 청소 상태 사진 중요)',
  },
  {
    id: 'cleaning_fee_with_clause',
    category: 'cleaning',
    title: '계약서 특약에 명시된 퇴실 청소비',
    verdict: 'check_special_term',
    summary: '특약에 합의한 금액이라면 원칙적으로 따르되, 과다 청구 시 실제 청소 영수증을 요청하세요.',
    legalBasis: '계약 자유 원칙 + 실제 지출 증빙 확인 권장',
  },
  {
    id: 'deposit_delay_new_tenant',
    category: 'cleaning',
    title: '“새 세입자 들어오면 보증금 줄게” 반환 지연',
    verdict: 'landlord',
    summary: '후속 세입자 유무와 무관하게 만기일·명도 시점에 보증금을 돌려줄 법적 의무가 있습니다.',
    legalBasis: '임대차 종료 시 동시이행 의무 · 미반환 시 임차권등기명령 및 지연이자 청구 가능',
  },
  {
    id: 'long_term_repair_fund',
    category: 'cleaning',
    title: '장기수선충당금 정산 미반환',
    verdict: 'landlord',
    summary: '관리비에 포함해 매달 낸 장기수선충당금은 원래 집주인 부담이므로 퇴실 시 전액 돌려받습니다.',
    legalBasis: '공동주택관리법 제30조 — 관리사무소에서 납부확인서 발급 후 임대인에게 정산 요청',
  },
] as const

export interface MoveOutAssessment {
  selectedItems: MoveOutDisputeItem[]
  landlordCount: number
  tenantDepreciatedCount: number
  checkSpecialTermCount: number
  yearsLived: number
  landlordClaimManwon: number
  /** 내용연수 기준 평균 잔존가치 비율 (0 ~ 100%) */
  depreciatedSharePct: number
  /** 감가상각 적용 시 임차인 참고 분담 추정액 (만원) */
  estimatedFairShareManwon: number
  /** 집주인 청구액 대비 절감 가능 추정액 (만원) */
  potentialSavingManwon: number
}

export function evaluateMoveOutDispute(
  selectedIds: readonly string[],
  yearsLived: number,
  landlordClaimManwon: number
): MoveOutAssessment {
  const safeYears = Math.max(0, Math.min(20, Number.isFinite(yearsLived) ? yearsLived : 2))
  const safeClaim = Math.max(0, Number.isFinite(landlordClaimManwon) ? landlordClaimManwon : 0)

  const selectedItems = MOVE_OUT_ITEMS.filter((item) => selectedIds.includes(item.id))
  const landlordCount = selectedItems.filter((i) => i.verdict === 'landlord').length
  const tenantDepreciatedCount = selectedItems.filter(
    (i) => i.verdict === 'tenant_depreciated'
  ).length
  const checkSpecialTermCount = selectedItems.filter(
    (i) => i.verdict === 'check_special_term'
  ).length

  // 임차인 귀책 항목이 전혀 없으면 잔존가치 부담 0%
  let depreciatedSharePct = 0
  if (tenantDepreciatedCount > 0) {
    const depItems = selectedItems.filter((i) => i.verdict === 'tenant_depreciated')
    const ratios = depItems.map((item) => {
      const life = item.usefulLifeYears ?? 5
      return Math.max(0.1, Math.min(1, (life - safeYears) / life))
    })
    const avgRatio = ratios.reduce((a, b) => a + b, 0) / ratios.length
    // 임대인 부담 항목이 섞여 있으면 그 비중만큼 추가 감액 참고
    const faultWeight = tenantDepreciatedCount / selectedItems.length
    depreciatedSharePct = Math.round(avgRatio * faultWeight * 100)
  } else if (checkSpecialTermCount > 0 && landlordCount === 0) {
    depreciatedSharePct = 50
  }

  const estimatedFairShareManwon = Math.round((safeClaim * depreciatedSharePct) / 100)
  const potentialSavingManwon = Math.max(0, Math.round(safeClaim - estimatedFairShareManwon))

  return {
    selectedItems,
    landlordCount,
    tenantDepreciatedCount,
    checkSpecialTermCount,
    yearsLived: safeYears,
    landlordClaimManwon: safeClaim,
    depreciatedSharePct,
    estimatedFairShareManwon,
    potentialSavingManwon,
  }
}

export type MoveOutMessageKind = 'reject_normal_wear' | 'propose_depreciation' | 'request_deposit'

export function buildMoveOutMessage(
  kind: MoveOutMessageKind,
  assessment: MoveOutAssessment
): string {
  const itemTitles = assessment.selectedItems.map((i) => i.title).join(', ') || '퇴실 확인 항목'

  if (kind === 'reject_normal_wear') {
    return [
      '안녕하세요, 임대인님. 퇴실 점검 관련하여 말씀해 주신 내용 확인했습니다.',
      `말씀하신 [${itemTitles}] 부분은 ${assessment.yearsLived}년간 정상적으로 거주하며 발생한 자연 마모(통상손모) 또는 임대인 수선 의무 범위에 해당해, 분쟁조정 기준상 임차인이 원상복구 비용을 부담하기 어렵습니다.`,
      '퇴실 시 내부 청소와 사진 기록을 깔끔히 정리해 두었으니, 보증금 전액(장기수선충당금 포함) 원만하게 정산 부탁드립니다. 감사합니다.',
    ].join('\n\n')
  }

  if (kind === 'propose_depreciation') {
    const claimText =
      assessment.landlordClaimManwon > 0
        ? `청구하신 ${assessment.landlordClaimManwon.toLocaleString('ko-KR')}만 원 전액이 아닌, 거주 기간(${assessment.yearsLived}년)에 따른 내용연수 감가상각을 반영한 약 ${assessment.estimatedFairShareManwon.toLocaleString('ko-KR')}만 원 선에서`
        : `신품 교체 전액이 아닌 거주 기간(${assessment.yearsLived}년)의 내용연수 감가상각과 실제 훼손 부위만 반영한 금액으로`

    return [
      '안녕하세요, 임대인님. 퇴실 시 확인된 부분에 대해 원만하게 협의하고자 연락드립니다.',
      `[${itemTitles}]과 관련해 임대차분쟁조정 기준상 신품 전체 교체가 아닌 잔존가치(감가상각) 및 실제 수리 영수증 기준 정산이 원칙으로 안내되고 있습니다.`,
      `${claimText} 상호 합의할 수 있을지 검토 부탁드리며, 실제 수리 견적서·영수증 공유해 주시면 확인 후 정산하겠습니다.`,
    ].join('\n\n')
  }

  return [
    '안녕하세요, 임대인님. 계약 만기 퇴실 및 보증금 반환 일정 확인차 연락드립니다.',
    '만기 당일 공과금 정산 및 열쇠 인도와 동시에 보증금 전액(장기수선충당금 정산분 포함) 반환을 요청드립니다.',
    '후속 세입자 계약 여부와 무관하게 만기일 반환이 원칙이며, 부득이하게 반환이 지연될 경우 임차권등기명령 등 보증금 보호 절차를 진행할 수밖에 없음을 미리 양해 말씀드립니다. 반환 예정 시각 회신 부탁드립니다.',
  ].join('\n\n')
}

export const MOVE_OUT_JSONLD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      name: '입주해 퇴실 원상복구 분쟁 판정기 · 수리비 감가상각 계산기',
      url: 'https://www.ipjuhae.com/tools/move-out',
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Web',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
      description:
        '이사 퇴실 시 벽지 변색·장판 눌림·결로 곰팡이·입주청소비·장기수선충당금 등 15대 분쟁 항목의 임대인/임차인 부담 기준과 감가상각 분담액을 무료로 판정하고 대응 카톡을 생성합니다.',
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: '햇빛 변색이나 가구 눌림도 세입자가 도배·장판비를 물어줘야 하나요?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '아니요. 정상적인 주거 생활에서 자연스럽게 생기는 변색·눌림은 통상손모(자연 노후)에 해당하며 임대인 부담이 원칙입니다.',
          },
        },
        {
          '@type': 'Question',
          name: '계약서에 청소비 특약이 없는데 집주인이 20만 원을 빼고 준다고 합니다.',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '계약서 특약에 퇴실 청소비 부담 조항이 없고 통상적인 수준으로 청소하고 퇴실했다면 일방적인 보증금 공제를 거절할 수 있습니다.',
          },
        },
      ],
    },
  ],
}
