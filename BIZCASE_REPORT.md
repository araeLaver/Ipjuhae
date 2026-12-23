# 입주해 사업화 점검 보고서 (코드 기준)

- 작성일: 2026-12-21 · 기준: `research/bizcase` 워크트리 (main `a8938a9f`와 같음)
- 방법: 코드 읽기와 검색만 함. 빌드·테스트·DB 조회·운영 사이트 접속은 하지 않음.
- 표기: **[확인]** = 코드에서 직접 봄 / **[추측]** = 코드로 확정 못 한 판단 / **확인 못 함** = 이번 조사로는 알 수 없음

---

## 결론 5줄

1. 지금 코드에서 **실제로 돈을 받는 경로는 집주인 매물 구독(Stripe, 월 19,900/49,900원) 하나뿐**이고, 운영 키가 없으면 "준비 중"으로 숨겨진다. 그런데 이 상품은 지금 주력 화면(/check·도구·커뮤니티)과 상관없는 매물 마켓 쪽 상품이다.
2. 중개사 "건당 9,900원"과 "등기부 변동 알림·Trust Card 정밀 리포트"는 **화면과 신청 폼만 있고 결제·제공 기능은 없다.** 신청은 전부 `waitlist` 테이블 한 곳에 쌓인다.
3. 퍼널은 **점검 결과 다음에서 끊긴다.** 결과는 이 기기(브라우저)에만 저장되고, 가입·계정 저장 유도가 없으며, 익명 이벤트에 사용자 구분값이 없어서 **전환율·재방문율을 잴 수 없다.**
4. 다시 오게 만드는 장치가 사실상 없다. 웹은 .ics 파일 내려받기뿐이고, 앱은 푸시 토큰만 저장하고 **서버에 푸시를 보내는 코드가 없다.** 만기 알림 계산 코드(`mobile/src/lib/lease-tools.ts`)는 있지만 어느 화면에서도 쓰지 않는다.
5. 돈을 받기 전에 막아야 할 것: **사업자 정보 표시 없음, 약관에 유료·환불 조항 없음, 개인정보처리방침에 처리위탁·국외이전(도쿄 리전, 해외 메일·결제·AI) 항목 없음**, 그리고 /broker 화면이 아직 없는 "변동 시 즉시 차단" 기능을 있는 것처럼 설명한다.

---

## 개선 후보

| 번호 | 개선할 것 | 왜 (사업 영향) | 근거 (파일) | 크기 | 우선순위 |
|---|---|---|---|---|---|
| 1 | 사업자 정보(상호·대표·사업자등록번호·통신판매업 신고번호·연락처)를 전 페이지 하단에 표시 | 유료 판매를 시작하려면 전자상거래법상 표시가 필요하고, 없으면 결제대행사 심사도 통과하기 어렵다 [추측: 법 해석] | 사이트 전체에서 "사업자등록번호/통신판매업" 검색 0건. `app/layout.tsx`에 footer 없음, `components/landing/footer.tsx`는 쓰는 곳 없음 | 작음 | 1 |
| 2 | 약관에 유료 서비스·결제·해지·환불(청약철회) 조항 추가 | 구독·건당 과금을 열면 바로 분쟁 근거가 된다. 지금 약관은 무료 서비스 기준 | `app/terms/page.tsx` 제1~8조, "결제/환불/유료" 검색 0건 | 작음 | 1 |
| 3 | 개인정보처리방침에 처리위탁(호스팅·메일·결제·AI)과 국외이전 항목 추가 | 서버가 도쿄(`nrt`)이고 메일(Resend/SendGrid)·결제(Stripe)·AI(OpenAI)가 해외 업체다. 빠지면 개인정보보호법 위반 소지와 평판 리스크 [추측: 법 해석] | `app/privacy/page.tsx` 1~7항에 위탁·국외이전 없음, `fly.toml` `primary_region = "nrt"`, `lib/email.ts`, `lib/stripe.ts`, `lib/openai.ts` | 작음 | 1 |
| 4 | /broker 문구를 실제 기능에 맞추기 ("근거 변동 감지 시 즉시 차단", "등기부 10초 분석" 등) | 같은 사이트의 사전 신청 카드는 "등기부 변동 알림은 아직 제공하지 않음"이라고 적고 있어 서로 모순된다. 중개사에게 과장 광고로 보일 수 있다 | `app/broker/page.tsx` 37·55행 vs `components/tools/registry-alert-cta.tsx` 29~30행. 등기부 자동 조회 연동 코드 확인 못 함(`lib/verification.ts`의 CODEF는 재직·소득용) | 작음 | 1 |
| 5 | 수익 상품을 하나로 정하고 결제 수단을 국내 PG(토스페이먼츠 등)로 검토 | 지금 유일한 결제(Stripe)는 주력이 아닌 집주인 매물 구독에 붙어 있다. Stripe는 한국 사업자 가입을 지원하지 않는 것으로 알려져 있다 [추측: 외부 사실, 이번에 확인 안 함] | `lib/plans.ts`, `lib/stripe.ts`, `app/api/landlord/subscription/checkout/route.ts`, `app/service/page.tsx` 46~77행 | 큼 | 1 |
| 6 | 중개사 건당 9,900원 과금을 실제로 구현(이용권·건수 차감·청구) 또는 수동 청구 절차 문서화 | 가격은 공개됐는데 받을 방법이 없다. 첫 B2B 매출 후보인데 신청 폼이 대기열 저장으로 끝난다 | `lib/broker-pilot.ts` 106~110행(가격), `components/broker/broker-pilot-form.tsx` 36행(`/api/waitlist`로 저장), `lib/compliance-gates.ts`의 `paid_pilot` 게이트는 정의만 있고 쓰는 곳 없음 | 중간 | 1 |
| 7 | 점검 결과 → "결과 저장·알림 받기" 가입(또는 이메일만 받는) 단계 추가 | 결과와 후보가 브라우저에만 남아 사람을 다시 부를 방법이 없다. 결과 화면 CTA는 질문하기·계약 전 대화·글 읽기뿐 | `components/deposit-risk-check.tsx` 241~251행, `components/check-candidates.tsx` 50행("이 기기에 후보를 저장") | 중간 | 1 |
| 8 | 익명 방문자 구분값(쿠키 단위 무작위 ID, 개인정보 아님)을 이벤트에 붙여 퍼널·재방문 측정 | 지금은 "횟수"만 있어 전환율·재방문율을 알 수 없다고 관리자 화면 스스로 적고 있다. 투자·지원사업·가격 결정 근거가 없다 | `lib/analytics-events.ts` 74~94행(user_id/session_id NULL 고정), `app/admin/operations/page.tsx` 74~76행 | 중간 | 2 |
| 9 | 빠진 추적 이벤트 추가: 사전 신청 제출, 중개사 파일럿 신청, 가입 시작/완료 경로, 결제 시작/완료 | 돈과 직결되는 단계가 이벤트 목록에 없다. `user_signup`은 소셜 로그인 콜백에서만 남는다 | `lib/analytics-events.ts` 12~40행, `app/auth/callback/route.ts` 68행, `components/tools/registry-alert-cta.tsx`(track 호출 없음) | 작음 | 2 |
| 10 | 등기부 재확인·만기 알림을 실제 발송(이메일 우선)으로 만들기 | 이 서비스의 자연스러운 재방문 시점은 잔금일·만기 2~6개월 전이다. 지금은 .ics 내려받기뿐이고 서버 발송 없음 | `lib/calendar-ics.ts`(브라우저 전용), `components/tools/contract-day-checklist.tsx` 249행, `mobile/src/lib/lease-tools.ts`(화면에서 import 0건) | 중간 | 2 |
| 11 | 앱 푸시 발송 경로 구현 (서버 발송 코드 + EAS/FCM 설정) | 앱 고유의 재방문 장치가 앱 쪽 토큰 저장에서 멈춰 있다 | `mobile/src/services/notificationService.ts` 114~117행(토큰 등록), `app/api/notifications/push-token/route.ts`(저장), 서버에서 `push_tokens`를 읽어 보내는 코드 없음 | 중간 | 2 |
| 12 | 사전 신청(waitlist)을 관심사별로 분리하고 같은 이메일 중복 신청 허용 | 등기 알림을 신청한 사람이 같은 이메일로 중개사 파일럿을 신청하면 409로 막힌다. 수요가 어디서 왔는지도 utm 문자열로만 구분된다 | `app/api/waitlist/route.ts` 104~115행, `components/broker/broker-pilot-form.tsx` 51~55행 | 작음 | 2 |
| 13 | 관리자 화면에 "주간 퍼널 + 사전 신청 출처별 수 + 매출" 한 장 요약 | 지금은 이벤트 횟수·회원 수·Stripe 청구서가 화면 3곳에 흩어져 있고, 사전 신청 출처별 집계가 없다 | `app/admin/page.tsx`, `app/admin/analytics/page.tsx`, `app/admin/operations/page.tsx`, `app/admin/inquiries/page.tsx` | 중간 | 3 |
| 14 | 점검 결과 본문에 계산 가정(경매 낙찰가율 70%, 등급 기준 60/80/90%)을 함께 표시 | "경매로 넘어갈 때" 숫자의 가정이 결과 화면에는 안 보이고 공유 카드에만 있다. 결과를 믿고 계약했다가 틀리면 평판 리스크 | `lib/deposit-risk.ts` 44·47·81~86행, `components/deposit-risk-check.tsx` 222~229행, `components/result-share-card.tsx` 108행 | 작음 | 3 |
| 15 | 쓰지 않는 마켓·대기열 화면과 코드 정리(또는 숨김) | 랜딩 컴포넌트는 쓰는 곳이 없고, 로그인 메뉴에는 매물·매칭·Trust 거래 등 주력이 아닌 메뉴가 많아 무엇을 파는 서비스인지 흐려진다 | `components/landing/*`(import 0건), `components/layout/header.tsx` 20~52행 | 중간 | 3 |

---

## 1. 수익 경로

| 수익 경로 | 상태 | 근거 |
|---|---|---|
| 집주인 매물 구독 (무료/베이직 19,900/프로 49,900원, 매물 수·추천 노출 제한) | **구현됨** [확인]. Stripe Checkout·고객 포털·웹훅(결제 완료/변경/해지/실패)까지 있다. 단, 운영 키 4개가 모두 있어야 열리고 없으면 /service에 "유료 결제는 준비 중"이 뜬다 | `lib/plans.ts`, `lib/stripe.ts`, `lib/billing.ts`, `app/api/landlord/subscription/{checkout,portal,confirmation}/route.ts`, `app/api/webhooks/stripe/route.ts`, `app/landlord/subscription/page.tsx`, `app/service/page.tsx` 63~76행 |
| ↳ 운영에서 실제로 켜져 있는지 | **확인 못 함** (.env와 운영 DB를 보지 않음) | — |
| ↳ 결제 실패 처리 | 로그만 남기고 사용자 통지·권한 조정 없음 [확인] | `app/api/webhooks/stripe/route.ts` 277~288행 |
| 중개사 파일럿 (첫 1건 무료, 이후 건당 9,900원) | **화면만 있음** [확인]. 신청 폼은 `waitlist`에 저장할 뿐, 이용권·건수 차감·청구 코드 없음. `paid_pilot` 준법 게이트도 정의만 있고 쓰는 곳 없음 | `app/broker/page.tsx` 193~209행, `lib/broker-pilot.ts`, `components/broker/broker-pilot-form.tsx`, `lib/compliance-gates.ts` 8행 |
| 등기부 변동 알림·Trust Card 정밀 리포트 (사전 신청 카드) | **화면만 있음**, 카드에 "준비 중, 아직 제공하지 않음"이라고 정직하게 적혀 있다 [확인]. 5개 화면(점검 결과·HUG·특약·전월세 전환·계약 당일) 하단에 붙어 있다 | `components/tools/registry-alert-cta.tsx`, `components/result-share-card.tsx` 315행 외 4곳 |
| Trust Card / 신뢰 거래 | 로그인 사용자용 화면(`app/trust/*`)과 B2B API(`app/api/v1/*`)는 있음. B2B API·자동 점수는 준법 게이트 승인 전까지 막혀 있다(fail-closed). **과금 연결은 없음** [확인] | `app/trust/`, `app/api/v1/organizations/route.ts` 32행, `app/api/v1/scores/.../route.ts` 49행 |
| 광고·제휴(대출·보증보험·이사·법률 연계 수수료) | **없음** [확인: 관련 코드 검색 결과 없음] | — |
| 개인(세입자) 유료 기능 | **없음**. /service에 "개인 계약 준비 도구 · 무료"로 명시 | `app/service/page.tsx` 27행 |

## 2. 퍼널

| 단계 | 있는 것 | 측정 | 끊기는 곳 |
|---|---|---|---|
| 첫 방문 | 홈(/)에서 `/check?from=home`으로 바로 보냄. 유입 태그(`from`, utm) 수집 | `page_view` (/check·/tools는 경로만 익명으로) | — |
| 점검 | /check 계산기, 등기부 붙여넣기, 국토부 실거래가로 시세 채우기 | `check_started` | — |
| 결과 | 등급·금액·다음 할 일·관련 글·공유 카드·사전 신청 카드 | `check_result_viewed`(등급만), `check_next_action_clicked` | 결과 다음 행동이 "질문하기 / 계약 전 대화 / 글 읽기"뿐. 가입·알림 유도 없음 |
| 저장 | 후보 5개 비교·체크리스트·백업 파일 내려받기·복원 — **전부 브라우저(기기)에만 저장** | `check_candidate_saved`, `check_checklist_updated`, `check_summary_requested`, `check_backup_restored` | 계정과 연결 안 됨. 브라우저를 지우거나 기기를 바꾸면 사라짐 |
| 가입 | 로그인·가입 화면은 있음. /check·도구 결과에서 가입으로 가는 링크는 찾지 못함 | `user_signup`(소셜 로그인 콜백에서만) | 가입할 이유(저장·알림)가 결과 화면에 없음 |
| 재방문 | 웹: 잔금일 .ics 내려받기. 로그인 사용자: 앱 내 알림 + 이메일(메시지·레퍼런스 등 마켓 기능용). 앱: 푸시 토큰 저장만 | 측정 불가 | 익명 이벤트에 사용자 구분값이 없어 재방문 자체를 셀 수 없음 |
| 유료 전환 | 집주인 구독(Stripe) | Stripe 청구서 조회(관리자 화면) | 점검 사용자(세입자)에게 팔 상품이 없음. 사전 신청·중개사 신청 제출은 추적 이벤트가 없음 |

근거: `app/page.tsx` 58행, `components/deposit-risk-check.tsx`, `components/check-candidates.tsx`, `components/tester-invite.tsx`, `lib/analytics-events.ts`, `lib/analytics-client.ts`, `app/auth/callback/route.ts` 68행, `lib/calendar-ics.ts`, `lib/notifications.ts`.

참고: 점검 결과에서 가장 크게 권하는 행동은 "앱 테스터 참여"(`TesterInvite`)다 [확인]. 지금 단계의 목표(앱 테스터 모집)와 수익 퍼널이 같은 자리를 놓고 경쟁한다 [추측].

## 3. 신뢰와 리스크

**있는 것 [확인]**
- 이용약관(`app/terms/page.tsx`, 시행 2026-12-05): 비중개·신용평가 아님·책임 한계·이의제기 절차. 수준은 무료 서비스용으로 무난하다.
- 개인정보처리방침(`app/privacy/page.tsx`): 수집 목적·항목·보유 기간·제3자 제공·파기·권리·보호책임자. 중개사 파일럿·사전 신청 정보 항목도 따로 있음.
- 점검 계산: "넣으신 숫자는 서버로 보내지 않습니다" 문구와 실제 구현이 맞다(이벤트는 등급만 보내고, 금액 키는 서버에서 버림) — `lib/analytics-events.ts` 178~186행.
- 데이터 출처: 실거래가 선택 화면에 "출처: 국토교통부 실거래가" 표시 — `components/market-price-picker.tsx` 290행.
- 결과 하단 면책 문구("넣으신 숫자만 가지고 계산… 등기부를 직접 확인하세요") — `components/deposit-risk-check.tsx` 294~301행.
- 자동 점수·외부 데이터·B2B API는 승인 기록이 없으면 막힘 — `lib/compliance-gates.ts`.

**빠진 것·리스크**
1. 사업자 정보 표시 없음 [확인] → 유료화 전 필수.
2. 약관에 결제·해지·환불 조항 없음 [확인].
3. 처리방침에 처리위탁·국외이전 항목 없음 [확인]. 서버 리전이 도쿄(`fly.toml`), 메일·결제·AI 업체가 해외.
4. /broker의 기능 설명이 실제와 다름 [확인]: "근거 변동 감지 시 링크 즉시 차단", "등기부 10초 분석". 등기부 자동 조회 연동 코드는 찾지 못했다. 사전 신청 카드는 같은 기능을 "아직 제공하지 않음"이라고 쓴다.
5. 계산 가정(낙찰가율 70%, 등급 기준선)이 결과 본문에 안 보임 [확인]. "여유 있음" 등급을 보고 계약했다가 손해를 보면 평판 리스크 [추측].
6. 개인정보 저장 위치 [확인]: 점검 입력값·후보 = 사용자 브라우저. 사전 신청(이메일·휴대폰·사무소명) = 운영 PostgreSQL `waitlist`. 회원·문서·구독 = 운영 PostgreSQL. 운영 DB의 실제 위치·암호화 설정은 확인 못 함.

## 4. 운영 준비

| 항목 | 상태 | 근거 |
|---|---|---|
| 관리자 대시보드 | 회원 수(세입자/집주인)·오늘 가입·프로필 완성·서류 대기, 최근 7일 가입 | `app/admin/page.tsx` |
| 서비스 운영·수익 | 답변 대기 질문 수, 정책소식 상태, 결제 설정 상태, 최근 7일 점검 이벤트 **횟수**, 활성 구독 수, 이번 달 Stripe 결제 완료액 | `app/admin/operations/page.tsx`, `lib/service-operations.ts` |
| 이벤트 분석 | 점검→다음 행동 30일, 계약 전 대화, 도구별 이용, 전체 누적 — 모두 횟수 | `app/admin/analytics/page.tsx` |
| 신청·고객 의견 | waitlist 목록 + 사용 중 의견(feature requests) | `app/admin/inquiries/page.tsx` |
| 그 밖 | 회원·서류·특허 문서·이의제기·접근 로그·Trust 엔진 | `app/admin/layout.tsx` 8~19행 |
| 지표 대시보드(전환율·재방문·코호트) | **없음**. 데이터 구조상 만들 수도 없음(익명 이벤트에 구분값 없음) | `lib/analytics-events.ts` |
| 고객 문의 경로 | 이메일(`mailto:` 공식 Gmail), 커뮤니티 질문(`/community#ask`), 앱/웹 의견 폼(`/api/feature-requests`), 약관 제8조. 전화·채팅 없음 | `app/service/page.tsx` 90~95행, `components/feedback/feature-request-form.tsx`, `app/terms/page.tsx` 103행 |

## 5. 앱 (mobile/)

| 항목 | 웹 | 앱 |
|---|---|---|
| 보증금 점검 | 있음 | 있음 (`DepositCheckScreen`, 특약 추천 포함) |
| 무료 도구 7종(/tools) | 있음 | **없음**. HUG·특약 계산 코드는 점검 화면 안에서 일부만 씀. 만기·갱신 계산(`lease-tools.ts`)은 화면에서 안 씀 |
| 커뮤니티 | 있음 | 있음 |
| 계약 전 대화 | 있음 | 있음 (`ContractTalkScreen`) |
| 매물·매칭·메시지·Trust 센터 | 있음 | 있음 (로그인 후) |
| 집주인 구독 결제 | 있음 | **없음** (구독·결제 화면 없음) |
| 사전 신청 카드 | 5곳 | **없음** |
| 추적 | 웹 이벤트 | `trackAnonymous` 있음 (`mobile/src/services/analytics.ts`) |
| 푸시 알림 | 해당 없음 | 권한 요청·토큰 등록·설정 화면 있음. **서버가 푸시를 보내는 코드 없음** [확인: `push_tokens`는 저장·삭제만 함] |
| 만기·잔금 알림 | .ics 내려받기 | **없음** (로컬 예약 알림 코드도 없음) |

앱 버전은 `app.json` 1.1.0. 스토어 출시·EAS 빌드 상태는 확인 못 함 (`mobile/RELEASE.md`, `mobile/store-listing.md`가 있으나 실제 제출 여부는 코드로 알 수 없음).

---

### 확인 못 한 것 (정리)
- 운영 환경에서 Stripe 키가 실제로 들어가 있는지, 결제가 한 건이라도 있었는지
- 운영 DB의 waitlist·회원·이벤트 실제 숫자
- 앱 스토어 출시·푸시(FCM/APNs) 설정 상태
- 등기부 자동 조회(외부 API) 연동이 코드 밖(별도 서비스)에 있는지
- 법률 해석(전자상거래법·개인정보보호법 적용 범위)은 전문가 확인 필요
