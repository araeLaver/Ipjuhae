export const BROKER_PILOT_REGIONS = [
  '성남 분당구 (정자·서현·야탑·이매)',
  '성남 판교 (삼평·백현·운중)',
  '성남 수정구 (신흥·태평·위례)',
  '성남 중원구 (모란·성남동)',
  '경기 인접 (광주·용인·수원)',
  '서울·수도권 기타',
] as const

export type BrokerPilotRegion = (typeof BROKER_PILOT_REGIONS)[number]

export interface BrokerPilotFormInput {
  officeName: string
  region: string
  phone: string
  email: string
  consent: boolean
  nonBrokerageAck: boolean
}

export interface BrokerPilotValidationResult {
  valid: boolean
  errors: Partial<Record<keyof BrokerPilotFormInput, string>>
  normalizedPhone: string
  normalizedEmail: string
  formattedName: string
}

const REGION_SHORT_LABEL: Record<string, string> = {
  '성남 분당구 (정자·서현·야탑·이매)': '분당',
  '성남 판교 (삼평·백현·운중)': '판교',
  '성남 수정구 (신흥·태평·위례)': '수정',
  '성남 중원구 (모란·성남동)': '중원',
  '경기 인접 (광주·용인·수원)': '경기인접',
  '서울·수도권 기타': '수도권',
}

/**
 * waitlist.name 컬럼(최대 50자)에 "[지역] 사무소명" 형식으로 정제 저장한다.
 */
export function formatBrokerWaitlistName(region: string, officeName: string): string {
  const shortRegion = REGION_SHORT_LABEL[region] ?? '성남권'
  const cleanedOffice = officeName.trim().replace(/\s+/g, ' ')
  const prefix = `[${shortRegion}] `
  return `${prefix}${cleanedOffice}`.slice(0, 50)
}

export function validateBrokerPilotInput(
  input: BrokerPilotFormInput
): BrokerPilotValidationResult {
  const errors: Partial<Record<keyof BrokerPilotFormInput, string>> = {}

  const office = input.officeName.trim()
  if (office.length < 2) {
    errors.officeName = '공인중개사무소명을 2자 이상 입력해주세요'
  } else if (office.length > 40) {
    errors.officeName = '사무소명은 40자 이하로 입력해주세요'
  }

  if (!input.region || !BROKER_PILOT_REGIONS.includes(input.region as BrokerPilotRegion)) {
    errors.region = '주요 중개 지역을 선택해주세요'
  }

  const digits = input.phone.replace(/[^0-9]/g, '')
  if (!/^01[016789][0-9]{7,8}$/.test(digits)) {
    errors.phone = '올바른 휴대폰 번호를 입력해주세요 (예: 010-1234-5678)'
  }

  const normalizedEmail = input.email.toLowerCase().trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    errors.email = '올바른 이메일 주소를 입력해주세요'
  }

  if (!input.consent) {
    errors.consent = '개인정보 수집·이용에 동의해주세요'
  }

  if (!input.nonBrokerageAck) {
    errors.nonBrokerageAck = '서비스 성격(중개 대행·신용평가 아님)을 확인해주세요'
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalizedPhone: digits,
    normalizedEmail,
    formattedName: formatBrokerWaitlistName(input.region, office),
  }
}

export const BROKER_PILOT_JSONLD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Service',
      name: '입주해 공인중개사무소 안심중개 검증카드 파일럿',
      provider: {
        '@type': 'Organization',
        name: '입주해 (Ipjuhae)',
        url: 'https://www.ipjuhae.com',
      },
      areaServed: ['경기도 성남시 분당구', '경기도 성남시 수정구', '경기도 성남시 중원구', '수도권'],
      description:
        '임대차 계약금 지급·서명 직전 원본 서류 유출 없이 최소 사실만 1장의 검증카드(Trust Card)로 공유하고, 계약 직전 근저당 등 근거 변동 시 즉시 차단·알림으로 중개 현장의 확인·설명 이력을 보호하는 확인 지원 도구입니다.',
      offers: {
        '@type': 'Offer',
        price: '9900',
        priceCurrency: 'KRW',
        description: '성남권 파일럿 파트너 첫 1건 무료 체험, 2건째부터 건당 9,900원 (월 고정비 0원)',
      },
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: '임대인(집주인)도 비용을 내야 하나요?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '아니요. 임대인의 자료 제출 및 선택 공개 기능은 전액 무료입니다. 계약마다 확인·설명을 반복하는 중개사무소에서 필요한 건에만 건별로 이용하는 구조입니다.',
          },
        },
        {
          '@type': 'Question',
          name: '신용정보법이나 공인중개사법 위반 소지는 없나요?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '입주해는 사람의 신용을 점수화하지 않고 제출 증빙의 출처·완전성·최신성·일치성·검증가능성(DATA SCORE)만 정리하며, 부동산 중개를 대행하지 않는 개업공인중개사 전용 확인·설명 지원 도구입니다. 원문 서류·주민등록번호·계좌번호는 상대방 공개 대상에서 제외됩니다.',
          },
        },
        {
          '@type': 'Question',
          name: '월 고정 구독료나 의무 약정이 있나요?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: '없습니다. 첫 1건은 실제 계약에 무료로 체험해 보실 수 있으며, 2건째부터 실제 사용하신 계약 건에만 건당 9,900원(파일럿 특별가)이 적용됩니다.',
          },
        },
      ],
    },
  ],
}
