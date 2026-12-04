/**
 * SEO JSON-LD structured data builders (WebApplication + FAQPage)
 * for high-intent Korean housing safety search queries on Google & Naver.
 */

export interface FaqEntry {
  question: string
  answer: string
}

export function buildToolJsonLd(params: {
  name: string
  url: string
  description: string
  faqs: FaqEntry[]
}) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: params.name,
        url: params.url,
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Web, Android, iOS',
        inLanguage: 'ko-KR',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'KRW',
        },
        description: params.description,
        publisher: {
          '@type': 'Organization',
          name: '입주해',
          url: 'https://www.ipjuhae.com',
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: params.faqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  }
}

export const CHECK_TOOL_JSONLD = buildToolJsonLd({
  name: '입주해 보증금 위험 점검 · 등기부 10초 자동 분석',
  url: 'https://www.ipjuhae.com/check',
  description:
    '매매 시세, 전세 보증금, 등기부 을구 근저당 채권최고액과 선순위 보증금으로 깡통전세·경매 손실 위험을 가입 없이 10초 만에 계산합니다.',
  faqs: [
    {
      question: '전세 보증금 안전 기준(깡통전세)은 어떻게 계산하나요?',
      answer:
        '보통 선순위 근저당 채권최고액과 선순위 세입자 보증금, 내 보증금을 합한 금액이 매매 시세의 70~80%를 넘거나 경매 낙찰가율(약 70%)을 초과하면 보증금 손실 위험이 커집니다.',
    },
    {
      question: '등기부등본에서 꼭 확인해야 할 6대 위험 신호는 무엇인가요?',
      answer:
        '경매개시결정, 신탁 등기(수탁자 동의 필수), 국세·지방세 압류, 가압류, 이전 세입자의 임차권등기명령, 소유권이전청구권 가등기가 있다면 계약 전 반드시 원인과 말소 여부를 확인해야 합니다.',
    },
    {
      question: '입력한 시세·보증금·등기부 텍스트는 서버에 저장되나요?',
      answer:
        '아니요. 숫자와 붙여넣은 등기부 텍스트 분석은 브라우저와 앱 기기 안에서만 계산되며 서버로 전송하거나 저장하지 않습니다.',
    },
  ],
})

export const HUG_TOOL_JSONLD = buildToolJsonLd({
  name: 'HUG 전세보증보험 126% 가입 가능 계산기',
  url: 'https://www.ipjuhae.com/tools/hug-check',
  description:
    '빌라·오피스텔 공시가격 126% 룰과 아파트 KB시세 90% 룰을 기준으로 HUG 전세보증금반환보증 가입 한도를 무료로 계산합니다.',
  faqs: [
    {
      question: 'HUG 전세보증보험 126% 룰이란 무엇인가요?',
      answer:
        'KB시세 등 공인 시세가 없는 빌라·다세대·오피스텔은 공동주택 공시가격의 140%를 주택가격으로 인정하고, 그 90%(즉 공시가격 × 126%) 이내여야 전세보증보험 가입 한도를 충족합니다.',
    },
    {
      question: '수도권과 비수도권의 HUG 보증금 한도 차이는 어떻게 되나요?',
      answer:
        'HUG 전세보증금반환보증은 수도권 보증금 7억원 이하, 비수도권 보증금 5억원 이하가 기본 가입 대상입니다.',
    },
    {
      question: '선순위 근저당이 있어도 전세보증보험에 가입할 수 있나요?',
      answer:
        '선순위 채권이 인정 주택가격의 60% 이하이고 선순위 채권과 내 보증금 합계가 주택가격의 90%(공시가격 126%) 이하이면 금액 기준을 충족합니다. 초과 시 잔금 동시 근저당 말소 특약이 필요합니다.',
    },
  ],
})

export const SPECIAL_TERMS_JSONLD = buildToolJsonLd({
  name: '전월세 계약 필수 특약 생성기 및 중개사 요청 문자',
  url: 'https://www.ipjuhae.com/tools/special-terms',
  description:
    '근저당 말소, 전세보증보험 미승인 시 계약금 반환, 잔금 익일 권리변동 금지 등 집 조건별 맞춤 특약과 정중한 카톡 요청 문자를 무료로 생성합니다.',
  faqs: [
    {
      question: '전세 계약서에 가장 중요한 필수 특약 3가지는 무엇인가요?',
      answer:
        '① 잔금 익일 24시까지 새로운 근저당·신탁 등 권리변동 금지, ② 임대인 국세·지방세 체납 없음 확인, ③ 전세보증보험 및 전세대출 미승인 시 계약 무효 및 계약금 전액 반환 특약이 핵심입니다.',
    },
    {
      question: '전세보증보험 가입이 거절됐을 때 계약금을 돌려받으려면 어떻게 해야 하나요?',
      answer:
        '계약서 특약에 임대인 또는 목적물 하자로 전세보증금반환보증 가입이 거절될 경우 계약을 무효로 하고 계약금 및 기지급금 전액을 즉시 반환한다는 문구를 명시해야 합니다.',
    },
    {
      question: '중개사나 집주인에게 특약을 어떻게 요청하는 것이 좋나요?',
      answer:
        '계약 당일 현장에서 급하게 요구하기보다 계약서 작성 전 미리 정중한 카톡·문자 메시지로 핵심 항목을 공유하고 합의해 두는 것이 안전합니다.',
    },
  ],
})

export const CONTRACT_DAY_JSONLD = buildToolJsonLd({
  name: '전월세 계약 당일 체크시트 · 잔금일 대항력 타임라인',
  url: 'https://www.ipjuhae.com/tools/contract-day',
  description:
    '가계약 전, 계약서 작성 당일, 잔금·열쇠 인수, 입주 직후까지 전월세 계약 필수 확인 15개 항목과 대항력(전입신고·확정일자) 타임라인을 체크하고 1장 PDF로 인쇄하세요.',
  faqs: [
    {
      question: '잔금일에 등기부등본을 왜 다시 떼어봐야 하나요?',
      answer:
        '계약서 작성일과 잔금일 사이에 임대인이 신규 근저당을 설정하거나 세금 압류가 들어올 수 있습니다. 잔금을 이체하기 직전 당일 발급본으로 갑구·을구 변동이 없는지 재확인해야 합니다.',
    },
    {
      question: '전입신고와 확정일자를 받으면 대항력은 언제 생기나요?',
      answer:
        '주택임대차보호법상 대항력은 주택 인도와 전입신고를 마친 다음 날 0시부터 효력이 발생합니다. 따라서 잔금 당일 즉시 전입신고와 확정일자를 완료하고, 계약서 특약으로 잔금 익일 24시까지 권리변동 금지 조항을 넣어야 안전합니다.',
    },
    {
      question: '위반건축물 여부와 임대인 세금 체납은 어디서 확인하나요?',
      answer:
        '위반건축물은 정부24 건축물대장 표제부 우측 상단의 "위반건축물" 표기 여부로 확인하고, 임대인 미납국세·지방세는 임대인 동의를 받아 홈택스·손택스 또는 세무서에서 열람할 수 있습니다.',
    },
  ],
})

export const RENT_CONVERT_JSONLD = buildToolJsonLd({
  name: '전월세 전환율 계산기 · 반전세 적정 월세 · 전세 환산',
  url: 'https://www.ipjuhae.com/tools/rent-convert',
  description:
    '전세→반전세 적정 월세와 월세→전세 환산 보증금을 법정 상한 전환율과 전세대출 금리 기준으로 무료 계산하고 중개사 협상 문자까지 생성합니다.',
  faqs: [
    {
      question: '법정 전월세 전환율 상한은 어떻게 계산하나요?',
      answer:
        '주택임대차보호법상 보증금의 전부 또는 일부를 월세로 전환할 때 적용하는 법정 상한은 "한국은행 기준금리 + 2.0%"와 "연 10%" 중 낮은 비율입니다. 기존 계약의 전환·갱신 시 적용되며, 신규 계약은 시중 전환율로 당사자 합의합니다.',
    },
    {
      question: '전세대출을 받는 것과 반전세 월세를 내는 것 중 무엇이 유리한가요?',
      answer:
        '적용 전월세 전환율이 내 전세대출 금리보다 낮으면 월세가 유리하고, 반대로 전세대출 금리가 더 낮으면 이자 비용 면에서는 전세대출이 유리합니다. 다만 깡통전세 위험이 있거나 HUG 보증보험 한도를 넘는 집이라면 보증금을 낮추는 반전세가 훨씬 안전할 수 있습니다.',
    },
    {
      question: '보증금 1억 원을 월세로 바꾸면 대략 얼마인가요?',
      answer:
        '전월세 전환율 4.5% 기준 월 약 37.5만원, 5.0% 기준 월 약 41.7만원, 5.5% 기준 월 약 45.8만원, 6.0% 기준 월 50만원 수준입니다.',
    },
  ],
})
