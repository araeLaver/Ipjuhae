# 2026-12-22 계약 후 상호 평가 요청 메일 (feat/review-request-email)

## 한 것
- `db/migration-051-review-requests.sql` + `db/migrate.ts` 매니페스트 등록 (운영 DB 미적용)
- `lib/review-requests.ts`: 플래그(`REVIEW_REQUESTS_ENABLED`), 대상 선정·행 생성·발송(배치 200, keyset), 메일 문구, 토큰 확인, 평가 저장
- `lib/broker-profiles.ts`: 조건을 `confirmedTransactionWhere(realtor, outcomes)`로 꺼내고 `CONFIRMED_TRANSACTION_WHERE`는 같은 문자열 그대로 유지
- `app/api/cron/review-requests/route.ts` (CRON_SECRET Bearer), `.github/workflows/cron.yml`에 09:00 KST(`0 0 * * *`) job 추가
- `app/reviews/request/[token]/page.tsx` + `components/reviews/review-request-form.tsx`, `app/api/reviews/request/[token]/route.ts`(GET·POST)
- `app/privacy/page.tsx` 2-5항·보유기간 항목 추가

## 판단
- 확인된 거래 조건은 중개사가 있는 거래만 통과한다(`t.realtor_id = t.realtor_id`). 중개사 없는 거래에는 메일이 가지 않는다.
- 행은 먼저 만들고(ON CONFLICT DO NOTHING) `sent_at`이 빈 행만 보낸다. 보내기 직전에 거래 조건·30일·수신자 탈퇴 여부를 다시 본다.
- `reviews`의 UNIQUE는 listing_id가 null이면 걸리지 않아 ON CONFLICT 대신 advisory lock + UPDATE→INSERT.
- 상대방 사용자 ID는 화면·응답에 내보내지 않고 제출도 역할 키(counterpart/broker)로 받는다.
- 수신 거부는 "메일에 회신" 안내만 있다(전용 수신 거부 저장소 없음).

## 검증
- vitest: review-requests(신규 lib·route), broker-profiles, check-reminders 2개 → 5 files / 63 tests 통과
- 대조군: 토큰 소유자 검사 제거 시 테스트 실패 확인 후 복구
- 로컬 ipjuhae-db(PG16) BEGIN…ROLLBACK에서 마이그레이션 + 모듈의 SQL 문자열 그대로 실측: 후보 3건(중개사 기록·취소·40일·중개사 없음·미래 제외), 탈퇴 수신자 미생성, 재실행 0건, sent 표시 후 제외, 취소 전환·탈퇴 시 발송 제외, 평가 upsert 1행, CASCADE
- `tsc --noEmit` exit 0, 변경 파일 eslint 통과

## 남은 것
- 운영 마이그레이션 적용 후 플래그 켜기
- `GET /api/reviews/user/[userId]`가 로그인한 누구에게나 한줄평·작성자 이름을 돌려준다 → "한줄평 비공개" 안내와 어긋남. 플래그 켜기 전에 정리 필요
- 브라우저로 화면 확인 안 함, 실제 메일 발송 안 함
