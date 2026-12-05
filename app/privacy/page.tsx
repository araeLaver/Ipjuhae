import type { Metadata } from 'next'
import { Header } from '@/components/layout/header'

export const metadata: Metadata = {
  title: '개인정보처리방침',
  description:
    '입주해의 개인정보처리방침을 확인하세요. 원문·고유식별정보 비공개 원칙, 거래단계별 최소수집, 중개사무소 파일럿 안내를 제공합니다.',
  openGraph: {
    title: '개인정보처리방침 | 입주해',
    description: '입주해의 개인정보처리방침을 확인하세요.',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: '입주해 개인정보처리방침' }],
  },
  robots: {
    index: false,
    follow: false,
  },
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-muted/50 dark:bg-background flex flex-col">
      <Header />
      <main className="flex-1 max-w-3xl mx-auto p-6 animate-fade-in">
        <h1 className="text-2xl font-bold mb-6">개인정보처리방침</h1>

        <div className="prose prose-sm max-w-none space-y-6 text-muted-foreground">
          <section>
            <h2 className="text-lg font-semibold text-foreground">1. 개인정보의 수집 및 이용 목적</h2>
            <p>입주해(이하 &quot;회사&quot;)는 다음 목적을 위해 최소한의 개인정보만 수집·이용합니다:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>회원 가입 및 관리: 본인 확인, 계정 보안, 서비스 부정 이용 방지</li>
              <li>
                거래 전 증빙 확인 및 검증카드(Trust Card) 발급: 재직·소득 구간·거주 이력 등 제출 증빙의 출처·완전성·최신성·일치성 확인(DATA SCORE 산출; 개인신용평가는 수행하지 않습니다) 및 이용자 동의에 따른 거래단계별 최소 사실 공유
              </li>
              <li>공인중개사무소 파일럿·사전 신청 응대: 도입 안내, 첫 1건 초기 세팅 지원, 문의 답변</li>
              <li>이의제기·정정 처리 및 서비스 개선: 오판정 재판정·열람자 통지, 익명 이용 통계 분석</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">2. 수집하는 개인정보 항목</h2>
            <ul className="list-disc pl-4 space-y-1">
              <li>필수(회원가입 시): 이메일, 비밀번호(이메일 가입 시), 회원 유형(임차인·임대인·공인중개사)</li>
              <li>소셜 로그인 시: 소셜 계정 고유 ID, 이름, 프로필 이미지, 이메일</li>
              <li>본인 확인 시: 휴대폰 번호</li>
              <li>프로필 작성 시: 이름(또는 마스킹 표기), 연령대, 가구 유형, 생활 패턴 정보</li>
              <li>증빙 확인 시(선택 제출): 재직 여부·소득 구간·거주 확인 증빙 자료 및 확인 상태 메타데이터(개인신용평점·신용등급은 수집·산출하지 않습니다)</li>
              <li>매물 등록 시: 도로명·지번 주소, 상세주소(동·호수 등은 비공개 관리)</li>
              <li>
                커뮤니티 글·댓글 작성 시: 작성한 내용. 계정 없이 작성하거나 신고하는 경우 접속 IP를 되돌릴 수 없게 해시한 값(원문 IP는 저장하지 않습니다)
              </li>
              <li>
                서비스 이용 통계: 화면 조회·버튼 클릭 횟수와 유입 경로 태그(UTM 등). 기기 식별자는 만들지 않습니다. 보증금 위험 점검(/check) 및 무료 계산기 화면의 입력 금액은 서버로 전송하지 않고 브라우저 로컬에서만 계산합니다.
              </li>
            </ul>
            <p className="mt-2">
              보증금 위험 점검(/check), HUG 126% 계산기, 전월세 전환율 계산기, 특약 생성기, 계약 당일 체크시트는 로그인 없이 사용하실 수 있습니다. 입력하신 시세·보증금·등기부 텍스트는 서버로 전송하지 않으며, 저장을 선택한 항목은 사용 중인 브라우저에만 보관됩니다.
            </p>
            <p className="mt-2">
              커뮤니티에 작성한 글은 로그인하지 않은 사람에게도 공개되며 검색엔진에 노출될 수 있습니다. 주소·건물명·소유자명 등 특정인을 알아볼 수 있는 정보는 적지 말아주세요.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">2-1. 커뮤니티 신고와 비공개 처리</h2>
            <p>
              커뮤니티 글과 댓글은 누구나 신고할 수 있습니다. 신고가 일정 수 이상 쌓이면 운영자 확인 전이라도 자동으로 비공개 처리되며, 운영자가 확인 후 삭제하거나 복원합니다. 신고 기록에는 신고 사유와 신고자 식별값(계정 ID 또는 IP 해시)이 남습니다.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">
              2-2. 거래단계별 최소공개 및 원문·고유식별정보 비공개 원칙
            </h2>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                <strong className="text-foreground">원문·고유식별정보 공개 제외:</strong> 주민등록번호, 계좌번호, 증빙 서류 원문 이미지는 거래 상대방(임대인·임차인·중개사) 공개 대상에서 원천 제외합니다.
              </li>
              <li>
                <strong className="text-foreground">목적·항목·수신자·기간별 선택 동의:</strong> 검증카드(Trust Card) 공유 시 이용자가 지정한 거래단계·수신자·목적·열람 기간 범위 내에서 최소 사실집합(참/거짓 또는 구간값)만 패키지별 암호화 키(AES-256-GCM)로 보호하여 제공합니다.
              </li>
              <li>
                <strong className="text-foreground">즉시 회수 및 키 폐기:</strong> 이용자가 공유를 회수하거나 기초 근거가 무효화된 경우 회사는 열람 세대를 즉시 갱신하고 해당 암호화 콘텐츠키를 폐기(DESTROYED)하여 기존 링크 접근을 즉시 차단합니다.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">
              2-3. 공인중개사무소 파일럿 및 사전 신청 정보
            </h2>
            <p>
              중개사무소 파일럿(/broker) 또는 사전 신청을 통해 수집되는 사무소명·지역·이메일·휴대폰 번호는 파일럿 안내, 초기 세팅 지원, 서비스 출시 통지 목적에 한해 이용하며, 이용자가 철회를 요청하거나 목적 달성 후 1년이 경과하면 지체 없이 파기합니다.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">3. 개인정보의 보유 및 이용 기간</h2>
            <p>
              회원 탈퇴 시까지 보유하며, 탈퇴 후 즉시 파기합니다. 단, 관계 법령에 의해 보존이 필요한 경우 해당 기간 동안 보관합니다.
            </p>
            <ul className="list-disc pl-4 space-y-1">
              <li>계약 또는 청약 철회에 관한 기록: 5년</li>
              <li>대금 결제 및 재화 공급에 관한 기록: 5년</li>
              <li>소비자 불만 또는 분쟁 처리·이의제기 정정 이력 기록: 3년</li>
              <li>커뮤니티 글·댓글 및 신고 기록: 작성자 삭제 요청 시까지</li>
            </ul>
            <p>
              매물 주소는 매물 관리·검색 제공을 위해 회원 탈퇴 또는 매물 삭제 시까지 보유합니다. 계약 점검 리포트와 연결된 매물 행은 참조 무결성을 위해 남길 수 있으나, 공개를 중단하고 주소와 상세주소는 즉시 비식별화합니다.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">4. 개인정보의 제3자 제공</h2>
            <p>
              회사는 원칙적으로 이용자의 별도 동의 없이 개인정보를 제3자에게 제공하지 않습니다. 다만, 이용자가 검증카드(Trust Card) 또는 프로필 공유를 직접 승인한 경우에 한해 지정된 수신자·목적·기간 범위 내의 최소 정보만 제공됩니다.
            </p>
            <p>
              공개 매물 화면에는 검색에 필요한 일반 주소만 표시하며, 동·호수 등 상세주소는 공개 API와 화면에 제공하지 않습니다.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">5. 개인정보의 파기</h2>
            <p>
              보유 기간이 경과하거나 처리 목적이 달성된 경우 지체 없이 해당 개인정보를 파기합니다. 전자적 파일은 복구 불가능한 방법으로, 종이 문서는 분쇄 또는 소각하여 파기합니다.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">6. 이용자의 권리</h2>
            <p>이용자는 언제든지 다음 권리를 행사할 수 있습니다:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>개인정보 열람 요구 및 검증카드 공유 즉시 회수</li>
              <li>오류 등에 대한 정정·재판정 요구</li>
              <li>삭제 및 회원 탈퇴 요구</li>
              <li>처리 정지 및 동의 철회 요구</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">7. 개인정보 보호책임자</h2>
            <p>개인정보 보호 및 이의제기와 관련한 문의는 아래 연락처로 문의해 주시기 바랍니다.</p>
            <p>개인정보 보호책임자: 김다운</p>
            <p>
              이메일:{' '}
              <a className="underline" href="mailto:ipjuhae.official@gmail.com">
                ipjuhae.official@gmail.com
              </a>
            </p>
          </section>

          <p className="text-xs text-muted-foreground pt-4 border-t">
            시행일: 2026년 12월 5일
          </p>
        </div>
      </main>
    </div>
  )
}
