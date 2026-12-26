# 입주해(Ipjuhae) 출시 현황 및 Orca IDE 기능 개선 핸드오프 (2026-12-25)

이 문서는 Orca IDE 워크트리(`origin/main` 기반)에서 다음 기능 개선·성능 최적화 작업을 이어서 진행할 때 기준이 되는 최신 출시 상태, 절대 회귀 금지 항목, 우선순위 백로그를 정리한 문서입니다.

---

## 1. 현재 서비스 · 스토어 출시 현황 (`2026-12-25` 기준)

| 플랫폼 | 버전 / 빌드 | 상태 | 핵심 메모 |
| :--- | :--- | :--- | :--- |
| **Web (`www.ipjuhae.com`)** | `main` (`715a9b54`) | **운영 중 (Fly.io)** | `/check`, 무료 도구 8종(`/tools/*`), `/broker`, `/community`, `/install` 라이브. 홈(`/`) 30초 프로덕션 TTL 캐시(`lib/home-content.ts`) 및 iOS 출시 즉시 전환 토글(`NEXT_PUBLIC_APP_STORE_LIVE`) 반영 완료. |
| **Android (Google Play)** | `1.1.0 (18)` 라이브 · `1.2.0 (19)` 빌드 완료 | **프로덕션 100% 출시 중** | `https://play.google.com/store/apps/details?id=com.ipjuhae.app` · 정책 위반 0건 · `1.2.0 (19)` R8 30MB 정식 서명 AAB 생성 완료 (`EAS Build 36b9d65d-1287-4c35-9c77-1f61148fe04d`). |
| **iOS (App Store)** | `1.1.0 (Build 4)` | **`WAITING_FOR_REVIEW`** | Apple ID `6846058361` · `12/24 07:47 KST` 제출. 연령 등급 `18+` (KR `19+`) 적용, `UIScene` 생명주기, Guideline 1.2(UGC 8종), Guideline 2.1(a)(뒤로가기 버튼) 전부 반영 완료. |

### 최근 주요 머지 커밋 (`main`)
- `715a9b54` (#256): 웹 `NEXT_PUBLIC_APP_STORE_LIVE` 토글(`lib/store-links.ts`, `components/tester-banner.tsx`, `components/install-guide.tsx`, `app/install/page.tsx`) + Android `1.2.0 (19)` 버전 업
- `8d09fb2c` (#255): Apple Guideline 1.2 UGC 안전장치(`mobile/src/lib/communitySafety.ts`) + Guideline 2.1(a) `HeaderBackButton`(`mobile/src/navigation/AppNavigator.tsx`) + 키보드 `Return` 키 연결
- `e165bd7d` (#242): 모바일 계약 만기 통보 기간 알림 (`lease-reminders.ts`)
- `47c3f337` / `ac206580` (#252, #253): 공인중개사 공개 프로필 및 메뉴 링크
- `02df49a0` (#236): Xcode 27 / iOS 27 `UIScene` Config Plugin(`mobile/plugins/with-ios-scene-delegate.js`), 채팅 백그라운드 폴링 중지, 홈 30초 TTL 캐시, 고객센터 이메일 통일

---

## 2. 절대 회귀 금지 가드레일 (스토어 심사 · 법률 준수)

Orca IDE에서 모바일·웹을 수정할 때 아래 항목은 **절대 삭제하거나 약화하지 마세요.**

1. **iOS 27 `UIScene` 생명주기 유지 (`mobile/plugins/with-ios-scene-delegate.js`)**
   - Xcode 27+ / iOS 27 SDK는 `UIApplicationSceneManifest` + `SceneDelegate`가 없으면 실행 즉시 크래시(`_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`)합니다.
   - `mobile/app.json`의 `"./plugins/with-ios-scene-delegate"` 등록을 유지하세요.
2. **Apple Guideline 1.2 (익명 UGC 안전장치 8종) 유지**
   - 관련 파일: `mobile/src/lib/communitySafety.ts`, `CommunityScreen.tsx`, `CommunityPostScreen.tsx`, `RegisterScreen.tsx`, `SettingsScreen.tsx`
   - 유지 항목: 무관용 EULA 동의 게이트, 유해어/스팸/주민번호 필터, 게시물·댓글 `숨기기`/`신고`/`차단` 및 피드 즉시 제거, 24시간 내 조치 안내, 앱 내 연락처(`ipjuhae.official@gmail.com`).
   - 참고: `__tests__/mobile/community-comments.test.tsx`는 `CommunityPostScreen` 내 `"운영자"` 텍스트가 관리자 배지 1곳에만 존재함을 검증하므로, 안내 문구에는 `"관리팀"` 또는 `"입주해"`를 사용하세요.
3. **Apple Guideline 2.1(a) 뒤로가기 버튼 (`AppNavigator.tsx`) 유지**
   - `react-native-screens ~4.16.0`에서 iOS/iPadOS 27 네이티브 스택 뒤로가기 버튼이 무응답하는 버그를 막기 위해 `HeaderBackButton` + `headerBackVisible: false` + `headerLeft`를 적용했습니다.
   - `react-native-screens`를 iOS 27 패치 버전으로 업그레이드하고 실기기/시뮬레이터 검증하기 전까지는 `HeaderBackButton`을 제거하지 마세요.
4. **Apple Guideline 5.1.1 미사용 권한 금지 (`mobile/app.json`)**
   - `expo-camera`와 `expo-image-picker` 모두 `"microphonePermission": false`를 유지하고 `NSMicrophoneUsageDescription`을 넣지 마세요 (`__tests__/mobile/ios-appstore-readiness.test.ts`로 보호 중).
5. **개인정보 · 특허 표기 원칙**
   - 공개 연락처는 반드시 공식 이메일 **`ipjuhae.official@gmail.com`**만 사용합니다(개인 휴대전화 번호 기재 금지).
   - 특허 표기는 특허법 제224조에 따라 반드시 **`특허 출원 중 (제10-2026-0126389호)`**로 표기합니다(`특허 출원 완료`·`특허 등록`·`특허 검증카드` 금지).

---

## 3. Orca IDE 기능 개선 · 성능 최적화 우선순위 백로그

### P0 — 모바일 UX & 성능 개선 (사용자 체감 최우선)
1. **모바일 홈 8종 도구 인앱 브라우저 전환 또는 네이티브 화면화**
   - 현재 `mobile/src/screens/HomeScreen.tsx`의 8종 무료 도구가 `Linking.openURL(...)`로 외부 브라우저(Safari/Chrome)를 열어 앱 이탈이 발생합니다.
   - `expo-web-browser`(`openBrowserAsync`)로 인앱 브라우저(SFSafariViewController / Chrome Custom Tabs)를 열거나, 사용량 상위 3종(HUG 126%, 퇴실 원상복구, 재계약 5%)을 네이티브 화면으로 승격하세요.
2. **탭 전환 시 중복 API 재호출 완화 (Stale-Time 스로틀링)**
   - `HomeScreen`, `ProfileScreen`, `CommunityScreen`, `MessagesScreen`의 `useFocusEffect`가 탭을 오갈 때마다 매번 전체 API를 재조회합니다.
   - 20~30초 stale-time(단, 당겨서 새로고침·글 작성 직후에는 강제 갱신)을 두어 화면 깜빡임과 네트워크 낭비를 줄이세요.
3. **Android 기술 권장사항 정리 & 미사용 파일 정리**
   - Google Play Console 기술 권장사항 확인: 대용량 비트맵 이미지 최적화(WebP/해상도 정리) 및 대화면(태블릿/폴더블) 대응 deprecated API 점검.
   - 미사용 컴포넌트 `mobile/src/components/TesterInvite.tsx` 정리(또는 최신 Play Store 링크 동기화).
   - `react-native-screens`를 Expo SDK 54 호환 최신 패치 버전으로 점검.

### P1 — 웹 전환율 & 중개사 유료 파일럿(사업성 검증)
1. **iOS 승인 즉시 웹 App Store 배지 활성화**
   - Apple `1.1.0 (Build 4)` 승인 확인 후 배포 환경(Fly.io secrets/env)에 `NEXT_PUBLIC_APP_STORE_LIVE=true`를 설정하면 홈 배너(`components/tester-banner.tsx`)와 `/install` 페이지에 App Store 다운로드 버튼이 자동 노출됩니다.
2. **성남권 중개사 파일럿 전환 퍼널 고도화 (`/broker`)**
   - 단국대 심사 피드백 핵심: 중개 현장의 **건별 결제율·반복사용률** 검증.
   - `/broker` 신청 폼 완료 후 즉시 1건 무료 체험(`Trust Card` 생성 플로우)으로 이어지는 온보딩 동선과 관리자 대시보드 내 파일럿 신청 현황/반복 사용 지표 확인 강화.
3. **웹 홈(`/`) 콜드스타트 TTFB 개선 & 이미지 최적화**
   - `app/page.tsx`의 콜드스타트 지연 개선 및 Next.js 빌드 시 경고 나는 `<img>` 태그(`app/properties/page.tsx`, `components/landlord/property-form.tsx` 등)를 `next/image`로 점진 전환.

### P2 — 서버 측 커뮤니티 안전장치 영속화 (계정 간 동기화)
- 현재 `숨기기`·`작성자 차단`은 기기 로컬(`AsyncStorage`) 즉시 반영 + 서버 신고(`POST /api/community/reports`) 전송 구조입니다.
- 로그인 사용자의 차단/숨김 목록을 PostgreSQL에 저장하고, 댓글 전용 신고 API(`POST /api/community/comments/[id]/reports`) 및 관리자 24시간 내 원클릭 삭제·계정 정지 패널을 고도화하면 멀티 디바이스 환경에서도 일관되게 동작합니다.

---

## 4. 작업 시작 전 체크 명령

```bash
# 1. 최신 main 동기화 확인
git fetch origin main && git log -5 --oneline origin/main

# 2. 웹 · 모바일 검증
npm run typecheck
npm run lint
npm run test:run
cd mobile && npx tsc --noEmit
```
