/**
 * 만기일 알림 예약 목록을 만드는 순수 함수.
 *
 * 만기일은 기기 밖으로 나가지 않는다. 날짜 계산은 `lease-tools`의 값을 그대로 쓰고,
 * 실제 예약과 취소는 `services/notificationService`가 맡는다.
 *
 * 알림은 잠금 화면에 그대로 보이므로 문구에 주소, 금액, 만기 날짜를 넣지 않는다.
 */

import { computeLeaseExpiryStatus, parseIsoDate } from './lease-tools';

/**
 * 이 기능이 예약하는 알림의 식별자 전부.
 *
 * 값을 고정해 두어 다시 예약하면 덮어쓰고, 취소는 이 목록만 대상으로 한다.
 * 배포 뒤 값을 바꾸거나 빼면 이전 버전이 예약한 알림을 취소할 수 없게 된다.
 */
export const LEASE_REMINDER_IDS = [
  'lease-reminder-window-start',
  'lease-reminder-deadline-14d',
  'lease-reminder-deadline-3d',
] as const;

export type LeaseReminderId = (typeof LEASE_REMINDER_IDS)[number];

export interface LeaseReminder {
  id: LeaseReminderId;
  /** 알림이 울리는 한국 날짜 (YYYY-MM-DD) */
  dateIso: string;
  fireAt: Date;
  title: string;
  body: string;
}

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const KST_OFFSET_HOURS = 9;
const REMINDER_HOUR_KST = 10;

/** 지금 이후에 울릴 알림만 이른 순서로 돌려준다. 만기일이 잘못됐으면 빈 목록이다. */
export function buildLeaseReminders(expiryIso: string, now: Date = new Date()): LeaseReminder[] {
  const status = computeLeaseExpiryStatus(expiryIso, now);
  const windowStart = status && parseIsoDate(status.windowStartIso);
  const windowEnd = status && parseIsoDate(status.windowEndIso);
  if (!windowStart || !windowEnd) return [];

  const reminder = (
    id: LeaseReminderId,
    dateUtcMs: number,
    title: string,
    body: string
  ): LeaseReminder => ({
    id,
    dateIso: new Date(dateUtcMs).toISOString().slice(0, 10),
    // 기기 시간대와 무관하게 한국 시간 오전 10시다.
    fireAt: new Date(dateUtcMs + (REMINDER_HOUR_KST - KST_OFFSET_HOURS) * MS_PER_HOUR),
    title,
    body,
  });

  return [
    reminder(
      'lease-reminder-window-start',
      windowStart.utcMs,
      '계약 갱신·퇴실 통보 기간이 시작됐어요',
      '재계약할지 이사할지 정하고 상대방에게 알려 주세요.'
    ),
    reminder(
      'lease-reminder-deadline-14d',
      windowEnd.utcMs - 14 * MS_PER_DAY,
      '계약 통보 마감이 14일 남았어요',
      '재계약이나 퇴실 의사를 문자로 남겨 두세요.'
    ),
    reminder(
      'lease-reminder-deadline-3d',
      windowEnd.utcMs - 3 * MS_PER_DAY,
      '계약 통보 마감이 3일 남았어요',
      '아직 알리지 않았다면 지금 상대방에게 알려 주세요.'
    ),
  ].filter((item) => item.fireAt.getTime() > now.getTime());
}
