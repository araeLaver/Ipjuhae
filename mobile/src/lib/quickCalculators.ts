/**
 * 홈 메인 v2.0 — 앱 내부 즉시 실행 4-in-1 계산기 & 현장 1탭 실전 시트 데이터.
 *
 * 외부 브라우저(Safari/Chrome) 이탈 없이 홈 화면 안에서 100% 로컬로 계산하고
 * 정중한 카톡 공유 초안과 계약 필수 특약을 즉시 복사/공유한다.
 */

import { manwon } from './depositRisk';

export interface Renewal5PctResult {
  currentDepositManwon: number;
  currentRentManwon: number;
  maxDepositManwon: number;
  maxRentManwon: number;
  depositIncreaseMaxManwon: number;
  rentIncreaseMaxManwon: number;
  shareText: string;
}

/**
 * 주택임대차보호법 제7조(차임 등의 증감청구권) — 직전 계약 대비 5% 상한 계산.
 */
export function calculateRenewal5Pct(
  currentDepositManwon: number,
  currentRentManwon: number
): Renewal5PctResult {
  const dep = Math.max(0, Number.isFinite(currentDepositManwon) ? currentDepositManwon : 0);
  const rent = Math.max(0, Number.isFinite(currentRentManwon) ? currentRentManwon : 0);
  const maxDepositManwon = Math.round(dep * 1.05);
  const maxRentManwon = Math.round(rent * 1.05 * 10) / 10;
  const depositIncreaseMaxManwon = Math.max(0, maxDepositManwon - dep);
  const rentIncreaseMaxManwon = Math.max(0, Math.round((maxRentManwon - rent) * 10) / 10);

  const shareText = [
    '[입주해 재계약 5% 상한 안내]',
    `• 현재 조건: 보증금 ${manwon(dep)}${rent > 0 ? ` / 월세 ${rent}만 원` : ''}`,
    `• 법정 5% 상한: 보증금 ${manwon(maxDepositManwon)}${rent > 0 ? ` / 월세 ${maxRentManwon}만 원` : ''}`,
    '• 갱신요구권은 계약 만기 6개월~2개월 전 문자·카톡 등 기록이 남는 수단으로 통보해 주세요.',
    '',
    '안녕하세요 임대인님, 현재 계약 갱신 의사가 있어 주택임대차보호법상 5% 범위 내에서 재계약 협의를 요청드립니다. 편하신 시간에 회신 부탁드립니다.',
  ].join('\n');

  return {
    currentDepositManwon: dep,
    currentRentManwon: rent,
    maxDepositManwon,
    maxRentManwon,
    depositIncreaseMaxManwon,
    rentIncreaseMaxManwon,
    shareText,
  };
}

export interface BrokerFeeResult {
  convertedBaseManwon: number;
  appliedRuleLabel: string;
  ratePct: number;
  capManwon: number | null;
  maxFeeManwon: number;
  shareText: string;
}

/**
 * 주택 임대차 법정 중개보수 상한 계산 (5천만 원 미만 ×70 경감 예외 반영, VAT 별도).
 */
export function calculateBrokerFee(
  depositManwon: number,
  monthlyRentManwon: number
): BrokerFeeResult {
  const dep = Math.max(0, Number.isFinite(depositManwon) ? depositManwon : 0);
  const rent = Math.max(0, Number.isFinite(monthlyRentManwon) ? monthlyRentManwon : 0);

  let convertedBaseManwon = dep + rent * 100;
  let appliedRuleLabel = '×100 환산';
  if (rent > 0 && convertedBaseManwon < 5000) {
    convertedBaseManwon = dep + rent * 70;
    appliedRuleLabel = '5천만 미만 ×70 경감';
  } else if (rent === 0) {
    appliedRuleLabel = '전세 기준';
  }

  let rate = 0.005;
  let capManwon: number | null = 20;
  if (convertedBaseManwon < 5000) {
    rate = 0.005;
    capManwon = 20;
  } else if (convertedBaseManwon < 10000) {
    rate = 0.004;
    capManwon = 30;
  } else if (convertedBaseManwon < 60000) {
    rate = 0.003;
    capManwon = null;
  } else if (convertedBaseManwon < 120000) {
    rate = 0.004;
    capManwon = null;
  } else if (convertedBaseManwon < 150000) {
    rate = 0.005;
    capManwon = null;
  } else {
    rate = 0.006;
    capManwon = null;
  }

  const rawFee = Math.round(convertedBaseManwon * rate * 10) / 10;
  const maxFeeManwon = capManwon != null ? Math.min(rawFee, capManwon) : rawFee;
  const ratePct = Math.round(rate * 1000) / 10;

  const shareText = [
    '[입주해 법정 중개보수 상한 계산]',
    `• 거래 조건: 보증금 ${manwon(dep)}${rent > 0 ? ` / 월세 ${rent}만 원` : ''}`,
    `• 환산보증금: ${manwon(convertedBaseManwon)} (${appliedRuleLabel})`,
    `• 법정 상한요율: ${ratePct}%${capManwon != null ? ` (한도 ${capManwon}만 원)` : ''}`,
    `• 최대 중개보수: ${maxFeeManwon.toLocaleString()}만 원 (부가세 별도, 상한 내 협의)`,
  ].join('\n');

  return {
    convertedBaseManwon,
    appliedRuleLabel,
    ratePct,
    capManwon,
    maxFeeManwon,
    shareText,
  };
}

export const ESSENTIAL_SPECIAL_TERMS: readonly string[] = [
  '① 임대인은 잔금 지급일 익일까지 해당 주택에 근저당권 등 일체의 제한물권을 설정하지 않으며, 위반 시 계약은 무효로 하고 계약금 및 지급금을 즉시 반환한다.',
  '② 전세보증금반환보증 가입이 임대인 또는 목적물의 사유로 불가할 경우, 본 계약은 해지되며 임대인은 수령한 계약금 및 중도금을 즉시 반환한다.',
  '③ 계약 체결 시점 등기부상 근저당권(채권최고액 ○○원)은 잔금 지급과 동시에 전액 말소하기로 하며, 미이행 시 계약 해지 및 손해배상 책임을 진다.',
];

export const CONTRACT_DAY_CHECKLIST: readonly { id: string; text: string }[] = [
  { id: 'c1', text: '계약 당일 아침 등기부등본 새로 발급해 갑구·을구 재확인' },
  { id: 'c2', text: '등기부 소유자 이름과 임대인 신분증·이체 계좌 예금주 일치 확인' },
  { id: 'c3', text: '잔금 이체 당일 즉시 주민센터/정부24 전입신고 + 확정일자 받기' },
  { id: 'c4', text: '근저당 설정 금지·보증보험 가입 조건 특약 계약서 기재 확인' },
  { id: 'c5', text: '입주 전 벽지·장판·옵션 파손 부위 타임스탬프 사진 촬영 보관' },
];

export const MOVEOUT_STANDARDS: readonly {
  item: string;
  verdict: string;
  tone: 'safe' | 'warn';
}[] = [
  { item: '햇빛 벽지 변색 · 가구 눌림 · 소량 못 자국', verdict: '임대인 부담 (통상 손모)', tone: 'safe' },
  { item: '특약 없는 입주청소비 일괄 청구', verdict: '부담 의무 없음', tone: 'safe' },
  { item: '반려동물 긁힘 · 흡연 변색 등 과실 파손', verdict: '감가상각 잔존가치만 부담', tone: 'warn' },
];

export const MOVEOUT_SHARE_TEXT = [
  '안녕하세요 임대인님, 퇴실 정산 관련하여 정중히 말씀드립니다.',
  '민법 제615조 및 대법원 판례상 통상적인 사용에 따른 자연 마모(벽지 변색·가구 눌림 등)는 임차인 원상복구 범위에 해당하지 않으며, 과실이 있는 부분도 국토부 수선주기 기준 감가상각 잔존가치 비율로 협의하는 것이 일반 기준입니다.',
  '입주 당시 사진과 현재 상태를 함께 확인해 원만히 정산 부탁드립니다.',
].join('\n\n');
