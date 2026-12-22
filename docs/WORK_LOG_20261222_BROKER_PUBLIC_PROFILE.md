# 2026-12-22 중개사 공개 프로필 (feat/broker-profile)

## 한 것
- `db/migration-050-broker-public-profiles.sql` + `db/migrate.ts` 매니페스트 등록 (운영 DB 미적용)
- `lib/broker-profiles.ts`: 플래그(`BROKER_PROFILES_ENABLED`), 무작위 slug(16자, 80비트), 3건 기준 요약, 집계 SQL, 본인 저장
- `app/brokers/[slug]/page.tsx`: 공개 페이지(force-dynamic, noindex). 비공개/없음/탈퇴/중개사 아님/플래그 꺼짐 → notFound
- `app/api/broker-profile/route.ts`: GET·PATCH, broker만, zod(표시명·사무소명에 이메일·전화번호 거부)
- `app/settings/broker-profile/page.tsx` + `components/settings/broker-profile-settings.tsx`: 공개 토글·표시명·사무소명·링크 복사
- `app/privacy/page.tsx` 2-4항 추가, `app/api/account/delete/route.ts`에서 탈퇴 시 프로필 삭제(savepoint)

## 판단
- 평가는 이 중개사가 맡은 **확인된 거래(completed/renewed)의 임대인·임차인**이 쓴 것만 센다.
  `reviews`는 로그인한 누구나 아무에게나 쓸 수 있어 그대로 세면 거래 없는 평가가 섞인다.
- 탈퇴 라우트의 삭제는 savepoint로 감쌌다. 표가 아직 없는 DB에서도 탈퇴가 깨지지 않게.

## 검증
- vitest: broker-profiles(신규), account-delete(-atomicity), broker-pilot-and-legal → 4 files / 41 tests 통과
- 대조군: 기준 3→2, `is_public = TRUE` 제거 시 5개 테스트 실패 확인 후 복구
- 로컬 Postgres(ipjuhae-db)에서 scratch 스키마 + ROLLBACK 트랜잭션으로 집계 SQL 실측: 거래 2건(취소·realtor 없음 제외), 평가 3건(무관 평가자 제외), 비공개 시 0행, slug CHECK 동작
- `tsc --noEmit` exit 0, `npm run lint` 변경 파일 경고 없음

## 남은 것
- 운영 마이그레이션 적용 후 플래그 켜기
- 중개사가 설정 화면(/settings/broker-profile)에 들어올 진입 링크 없음 (가입 후 /community로 감)
- `types/database.ts`의 `user_type` 유니온에 'broker' 없음 (라우트는 문자열 비교)
- 브라우저로 화면 확인 안 함
