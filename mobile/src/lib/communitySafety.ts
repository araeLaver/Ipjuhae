/**
 * 커뮤니티 안전 정책 · 유해 콘텐츠 필터 · EULA 동의 · 즉시 숨김/차단 스토어.
 *
 * Apple App Store Guideline 1.2 (User Generated Content) 요건 충족:
 * - 유해 콘텐츠·악성 사용자 무관용 원칙(EULA) 명시 및 동의 게이트
 * - 욕설·혐오·스팸·개인정보 유출 필터링
 * - 게시물·댓글 신고 및 24시간 이내 조치 안내
 * - 악성 사용자 차단 및 피드에서 즉시 제거
 * - 앱 내 신고 연락처(ipjuhae.official@gmail.com) 제공
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BLOCKED_COMMUNITY_USERS_KEY,
  COMMUNITY_EULA_ACCEPTED_KEY,
  HIDDEN_COMMUNITY_COMMENTS_KEY,
  HIDDEN_COMMUNITY_POSTS_KEY,
} from '../services/storageKeys';

export const MODERATION_CONTACT_EMAIL = 'ipjuhae.official@gmail.com';
export const MODERATION_TERMS_URL = 'https://www.ipjuhae.com/terms';

export const COMMUNITY_EULA_TITLE = '커뮤니티 이용약관(EULA) · 안전 정책 동의';
export const COMMUNITY_EULA_SUMMARY =
  '입주해는 욕설·혐오·괴롭힘·음란·사기·명예훼손·스팸·개인정보 유출 등 불쾌하거나 유해한 콘텐츠 및 악성 사용자에 대해 무관용 원칙(Zero Tolerance)을 적용합니다. 신고된 유해 콘텐츠는 24시간 이내 검토 후 삭제되며 위반 작성자는 이용 정지(차단) 조치됩니다.';

export const MODERATION_SLA_MESSAGE =
  '신고가 접수되었으며 해당 콘텐츠가 즉시 숨겨졌습니다. 입주해 관리팀이 24시간 이내 검토 후 유해 게시물 삭제 및 위반 작성자 이용 정지 조치를 진행합니다.';

export const REPORT_REASONS = [
  '욕설·혐오·괴롭힘',
  '광고·스팸',
  '개인정보 노출',
  '허위 정보·사기',
] as const;

export interface CommunitySafetyState {
  eulaAccepted: boolean;
  hiddenPostIds: string[];
  hiddenCommentIds: string[];
  blockedAuthorKeys: string[];
}

export const DEFAULT_SAFETY_STATE: CommunitySafetyState = {
  eulaAccepted: false,
  hiddenPostIds: [],
  hiddenCommentIds: [],
  blockedAuthorKeys: [],
};

const OBJECTIONABLE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /(시발|씨발|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|개새끼|새끼야|존나|ㅈㄴ|미친놈|미친년|지랄|꺼져|죽어라|창녀|걸레|느금마)/i,
    reason: '욕설·비하·괴롭힘 표현이 포함되어 게시할 수 없습니다.',
  },
  {
    pattern: /\b(fuck|shit|bitch|asshole|cunt|nigger|faggot|retard|kys|kill yourself)\b/i,
    reason: '부적절한 욕설 또는 혐오 표현이 포함되어 게시할 수 없습니다.',
  },
  {
    pattern: /(카지노|바카라|토토사이트|불법도박|성인방송|조건만남|출장마사지|대출작업|작업대출|텔레그램\s*@)/i,
    reason: '불법 광고·스팸성 표현이 포함되어 게시할 수 없습니다.',
  },
  {
    pattern: /\b\d{6}-[1-4]\d{6}\b/,
    reason: '주민등록번호 등 민감한 개인정보는 게시할 수 없습니다.',
  },
];

/**
 * 게시물 제목·본문 또는 댓글의 유해 표현 여부를 검사한다.
 */
export function checkObjectionableContent(
  text: string
): { ok: true } | { ok: false; reason: string } {
  const normalized = text.trim();
  for (const { pattern, reason } of OBJECTIONABLE_PATTERNS) {
    if (pattern.test(normalized)) {
      return { ok: false, reason };
    }
  }
  return { ok: true };
}

export function postAuthorBlockKey(postId: string): string {
  return `post:${postId}`;
}

export function commentAuthorBlockKey(commentId: string): string {
  return `comment:${commentId}`;
}

function parseIdList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function uniquePush(list: string[], value: string): string[] {
  return list.includes(value) ? list : [...list, value];
}

export async function loadCommunitySafetyState(): Promise<CommunitySafetyState> {
  try {
    const [eulaRaw, postsRaw, commentsRaw, blockedRaw] = await Promise.all([
      AsyncStorage.getItem(COMMUNITY_EULA_ACCEPTED_KEY),
      AsyncStorage.getItem(HIDDEN_COMMUNITY_POSTS_KEY),
      AsyncStorage.getItem(HIDDEN_COMMUNITY_COMMENTS_KEY),
      AsyncStorage.getItem(BLOCKED_COMMUNITY_USERS_KEY),
    ]);
    return {
      eulaAccepted: eulaRaw === 'true',
      hiddenPostIds: parseIdList(postsRaw),
      hiddenCommentIds: parseIdList(commentsRaw),
      blockedAuthorKeys: parseIdList(blockedRaw),
    };
  } catch {
    return DEFAULT_SAFETY_STATE;
  }
}

export async function acceptCommunityEula(): Promise<void> {
  await AsyncStorage.setItem(COMMUNITY_EULA_ACCEPTED_KEY, 'true').catch(() => undefined);
}

export async function hideCommunityPost(
  current: CommunitySafetyState,
  postId: string
): Promise<CommunitySafetyState> {
  const hiddenPostIds = uniquePush(current.hiddenPostIds, postId);
  await AsyncStorage.setItem(HIDDEN_COMMUNITY_POSTS_KEY, JSON.stringify(hiddenPostIds)).catch(
    () => undefined
  );
  return { ...current, hiddenPostIds };
}

export async function hideCommunityComment(
  current: CommunitySafetyState,
  commentId: string
): Promise<CommunitySafetyState> {
  const hiddenCommentIds = uniquePush(current.hiddenCommentIds, commentId);
  await AsyncStorage.setItem(
    HIDDEN_COMMUNITY_COMMENTS_KEY,
    JSON.stringify(hiddenCommentIds)
  ).catch(() => undefined);
  return { ...current, hiddenCommentIds };
}

export async function blockCommunityAuthor(
  current: CommunitySafetyState,
  authorKey: string,
  opts?: { postId?: string; commentId?: string }
): Promise<CommunitySafetyState> {
  const blockedAuthorKeys = uniquePush(current.blockedAuthorKeys, authorKey);
  const hiddenPostIds = opts?.postId
    ? uniquePush(current.hiddenPostIds, opts.postId)
    : current.hiddenPostIds;
  const hiddenCommentIds = opts?.commentId
    ? uniquePush(current.hiddenCommentIds, opts.commentId)
    : current.hiddenCommentIds;

  await Promise.all([
    AsyncStorage.setItem(BLOCKED_COMMUNITY_USERS_KEY, JSON.stringify(blockedAuthorKeys)),
    AsyncStorage.setItem(HIDDEN_COMMUNITY_POSTS_KEY, JSON.stringify(hiddenPostIds)),
    AsyncStorage.setItem(HIDDEN_COMMUNITY_COMMENTS_KEY, JSON.stringify(hiddenCommentIds)),
  ]).catch(() => undefined);

  return {
    ...current,
    blockedAuthorKeys,
    hiddenPostIds,
    hiddenCommentIds,
  };
}

export async function clearCommunitySafetyFilters(): Promise<void> {
  await Promise.all([
    AsyncStorage.removeItem(HIDDEN_COMMUNITY_POSTS_KEY),
    AsyncStorage.removeItem(HIDDEN_COMMUNITY_COMMENTS_KEY),
    AsyncStorage.removeItem(BLOCKED_COMMUNITY_USERS_KEY),
  ]).catch(() => undefined);
}
