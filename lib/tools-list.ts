/**
 * 무료 도구 목록. /tools 페이지와 홈이 같이 쓴다.
 * 도구를 추가하면 여기 한 곳만 고친다(__tests__/app/tools-index.test.tsx 가 빠진 도구를 잡는다).
 */
export const TOOLS: ReadonlyArray<{ href: string; name: string; summary: string }> = [
  {
    href: '/tools/hug-check',
    name: 'HUG 전세보증보험 한도',
    summary: '공시가격 126%, 시세 90% 기준으로 가입 가능한 보증금을 계산합니다.',
  },
  {
    href: '/tools/special-terms',
    name: '전세 필수 특약',
    summary: '근저당, 보증보험, 전세대출 조건에 맞는 특약 문구를 만듭니다.',
  },
  {
    href: '/tools/contract-day',
    name: '계약 당일 체크',
    summary: '계약금 송금 전부터 잔금일 전입신고까지 15개 항목을 순서대로 확인합니다.',
  },
  {
    href: '/tools/rent-convert',
    name: '전월세 전환',
    summary: '전세를 월세로, 월세를 전세로 바꿀 때 적정 금액을 계산합니다.',
  },
  {
    href: '/tools/renewal-5pct',
    name: '재계약 5% 상한',
    summary: '집주인이 요구한 인상액이 5% 상한을 넘는지 확인합니다.',
  },
  {
    href: '/tools/move-out',
    name: '퇴실 원상복구',
    summary: '벽지, 장판, 청소비 같은 항목을 누가 부담하는지 기준을 봅니다.',
  },
  {
    href: '/tools/broker-fee',
    name: '중개보수 상한',
    summary: '법정 복비 상한과 월세 연말정산 환급액을 계산합니다.',
  },
]
