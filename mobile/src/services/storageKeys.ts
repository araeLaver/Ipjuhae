/**
 * 기기에 영속되는 AsyncStorage 키.
 *
 * 세션 정리(`apiClient.clearTokens`)와 알림 등록(`notificationService`)이 같은 키를
 * 다뤄야 하는데, `notificationService`가 `apiClient`를 import하므로 상수를 한쪽에
 * 두면 순환 import가 된다. 양쪽이 여기서만 가져온다.
 */

export const AUTH_TOKEN_KEY = 'auth_token';
export const REFRESH_TOKEN_KEY = 'refresh_token';

/**
 * Expo push token. 세션이 아니라 기기에 묶인 값이지만 세션과 함께 비워야 한다 —
 * `push_tokens.token`이 UNIQUE라 기기 토큰의 소유자를 옮기는 유일한 수단이
 * `PUT /notifications/push-token`의 `ON CONFLICT DO UPDATE SET user_id`이고,
 * 저장값이 남아 있으면 재등록을 건너뛰어 이전 계정이 이 기기를 계속 가리킨다.
 */
export const PUSH_TOKEN_KEY = 'expo_push_token';

export const PUSH_PREFERENCE_KEY = 'push_notifications_enabled';

/**
 * 서버 삭제를 못 끝낸 토큰을 다음 복귀까지 들고 있는 자리.
 *
 * 정리 `DELETE`가 **401**로 실패하면 그 401이 `clearTokens()`를 태워
 * `PUSH_TOKEN_KEY`까지 지운다. 지울 토큰이 사라지면 재시도가 영영 안 걸리므로
 * 여기에 옮겨 둔다. `PUSH_TOKEN_KEY`에 되돌려 놓지 않는 이유는 그 값이
 * "이 기기가 서버에 올려 둔 토큰"을 뜻하고, 남아 있으면 다음 계정의 재등록
 * `PUT`이 생략되기 때문이다 — 위 주석의 소유자 이전이 막힌다.
 * 정리만 여기를 보고, 등록은 보지 않는다.
 */
export const PUSH_PENDING_REVOKE_KEY = 'expo_push_token_pending_revoke';

/** 회원가입 시 입력한 표시 이름(서버 프로필 완성 전 홈·프로필 폴백용). 로그아웃 시 정리. */
export const LOCAL_USER_NAME_KEY = 'local_user_display_name';

/**
 * 만기일 알림 토글. 만기일과 같이 계정이 아니라 기기에 묶인 값이라
 * 로그아웃과 세션 만료 때 지우지 않는다. 서버로 전송하지 않는다.
 */
export const LEASE_REMINDER_PREFERENCE_KEY = 'lease_reminders_enabled_v1';

/** 기기 로컬에만 저장하는 보증금 점검 후보 집 목록(최대 5곳). 서버로 전송하지 않는다. */
export const DEPOSIT_CANDIDATES_KEY = 'deposit_check_candidates_v1';

/** 커뮤니티 이용약관(EULA) · 유해 콘텐츠 무관용 정책 동의 여부 (Apple Guideline 1.2). */
export const COMMUNITY_EULA_ACCEPTED_KEY = 'community_eula_accepted_v1';

/** 사용자가 피드에서 즉시 숨긴 커뮤니티 게시글 ID 목록. */
export const HIDDEN_COMMUNITY_POSTS_KEY = 'community_hidden_posts_v1';

/** 사용자가 즉시 숨긴 커뮤니티 댓글 ID 목록. */
export const HIDDEN_COMMUNITY_COMMENTS_KEY = 'community_hidden_comments_v1';

/** 사용자가 차단한 커뮤니티 작성자 키 목록. */
export const BLOCKED_COMMUNITY_USERS_KEY = 'community_blocked_users_v1';
