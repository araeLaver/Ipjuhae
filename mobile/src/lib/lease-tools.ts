/**
 * 모바일 홈에서 1탭으로 여는 무료 임대차 도구 8종과
 * 전월세 만기일 D-Day · 갱신요구권(6개월~2개월 전) 계산 유틸리티.
 *
 * 주택임대차보호법 제6조(계약의 갱신) 및 제6조의3(계약갱신 요구 등) 기준:
 * 임대차기간이 끝나기 6개월 전부터 2개월 전까지의 기간에 갱신요구·해지 통보.
 */

export interface MobileFreeTool {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  url: string;
}

export const LEASE_EXPIRY_STORAGE_KEY = 'ipjuhae_lease_expiry_v1';

export const MOBILE_FREE_TOOLS: readonly MobileFreeTool[] = [
  {
    id: 'deposit-check',
    badge: '보증금',
    title: '보증금·등기부 분석',
    subtitle: '시세 대비 위험도 10초 계산',
    url: 'https://www.ipjuhae.com/check?from=app_home',
  },
  {
    id: 'move-out',
    badge: '퇴실 분쟁',
    title: '원상복구·수리비 판정',
    subtitle: '15대 분쟁 부담·감가상각',
    url: 'https://www.ipjuhae.com/tools/move-out?from=app_home',
  },
  {
    id: 'renewal-5pct',
    badge: '재계약',
    title: '재계약 5% 상한',
    subtitle: '갱신요구권·통보 기한·카톡',
    url: 'https://www.ipjuhae.com/tools/renewal-5pct?from=app_home',
  },
  {
    id: 'hug-check',
    badge: '보증보험',
    title: 'HUG 126% 판정',
    subtitle: '공시가격·시세 가입 한도',
    url: 'https://www.ipjuhae.com/tools/hug-check?from=app_home',
  },
  {
    id: 'broker-fee',
    badge: '복비·환급',
    title: '복비 상한·월세 공제',
    subtitle: '법정 복비·연말정산 환급액',
    url: 'https://www.ipjuhae.com/tools/broker-fee?from=app_home',
  },
  {
    id: 'rent-convert',
    badge: '전환율',
    title: '전월세 전환율',
    subtitle: '반전세 환산·협상 문자',
    url: 'https://www.ipjuhae.com/tools/rent-convert?from=app_home',
  },
  {
    id: 'special-terms',
    badge: '특약 복사',
    title: '필수 특약·요청 카톡',
    subtitle: '근저당·보증보험 특약 초안',
    url: 'https://www.ipjuhae.com/tools/special-terms?from=app_home',
  },
  {
    id: 'contract-day',
    badge: '체크시트',
    title: '계약 당일 15대 체크',
    subtitle: '잔금·전입신고 타임라인',
    url: 'https://www.ipjuhae.com/tools/contract-day?from=app_home',
  },
] as const;

export type LeaseExpiryPhase =
  | 'before_window'
  | 'open_now'
  | 'implicit_renewal'
  | 'expired';

export interface LeaseExpiryStatus {
  expiryIso: string;
  daysUntilExpiry: number;
  windowStartIso: string;
  windowEndIso: string;
  phase: LeaseExpiryPhase;
  badge: string;
  headline: string;
  detail: string;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatUtcIso(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function parseIsoDate(iso: string): { year: number; month: number; day: number; utcMs: number } | null {
  const match = ISO_DATE_RE.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day, utcMs };
}

function subtractMonthsUtc(year: number, month: number, day: number, months: number): number {
  const zeroMonth = year * 12 + (month - 1) - months;
  const targetYear = Math.floor(zeroMonth / 12);
  const targetMonthIndex = ((zeroMonth % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  return Date.UTC(targetYear, targetMonthIndex, Math.min(day, maxDay));
}

export function computeLeaseExpiryStatus(
  expiryIso: string,
  today: Date = new Date()
): LeaseExpiryStatus | null {
  const parsed = parseIsoDate(expiryIso);
  if (!parsed) return null;

  const todayUtcMs = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const daysUntilExpiry = Math.round((parsed.utcMs - todayUtcMs) / MS_PER_DAY);

  const windowStartMs = subtractMonthsUtc(parsed.year, parsed.month, parsed.day, 6);
  const windowEndMs = subtractMonthsUtc(parsed.year, parsed.month, parsed.day, 2);
  const windowStartIso = formatUtcIso(windowStartMs);
  const windowEndIso = formatUtcIso(windowEndMs);

  if (daysUntilExpiry < 0) {
    return {
      expiryIso: formatUtcIso(parsed.utcMs),
      daysUntilExpiry,
      windowStartIso,
      windowEndIso,
      phase: 'expired',
      badge: '만기일 경과',
      headline: `만기일로부터 D+${Math.abs(daysUntilExpiry)}`,
      detail: '새 계약 만기일로 수정해 다음 갱신·퇴실 통보 기한을 관리하세요.',
    };
  }

  if (todayUtcMs < windowStartMs) {
    return {
      expiryIso: formatUtcIso(parsed.utcMs),
      daysUntilExpiry,
      windowStartIso,
      windowEndIso,
      phase: 'before_window',
      badge: '통보 기간 전',
      headline: `만기까지 D-${daysUntilExpiry}`,
      detail: `갱신요구·퇴실 통보 기간은 ${windowStartIso} ~ ${windowEndIso}입니다.`,
    };
  }

  if (todayUtcMs <= windowEndMs) {
    return {
      expiryIso: formatUtcIso(parsed.utcMs),
      daysUntilExpiry,
      windowStartIso,
      windowEndIso,
      phase: 'open_now',
      badge: '지금 통보 가능',
      headline: `만기까지 D-${daysUntilExpiry} · 갱신 통보 기간`,
      detail: `${windowEndIso} 전까지 재계약(5% 상한) 또는 퇴실 의사를 문자로 남기세요.`,
    };
  }

  return {
    expiryIso: formatUtcIso(parsed.utcMs),
    daysUntilExpiry,
    windowStartIso,
    windowEndIso,
    phase: 'implicit_renewal',
    badge: '2개월 마감 경과',
    headline:
      daysUntilExpiry === 0
        ? '오늘이 계약 만기일입니다 (D-Day)'
        : `만기까지 D-${daysUntilExpiry} · 묵시적 갱신 구간`,
    detail: `통보 마감(${windowEndIso})이 지났습니다. 양측 이의가 없다면 기존 조건으로 묵시적 갱신될 수 있습니다.`,
  };
}
