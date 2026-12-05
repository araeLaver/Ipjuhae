import type { Metadata } from 'next'
import Link from 'next/link'
import { Header } from '@/components/layout/header'

export const metadata: Metadata = {
  title: '이용약관',
  description:
    '입주해 서비스 이용약관을 확인하세요. 비중개·비신용평가 원칙, 거래단계별 최소공개, 이의제기·정정본 절차를 안내합니다.',
  openGraph: {
    title: '이용약관 | 입주해',
    description: '입주해 서비스 이용약관을 확인하세요.',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: '입주해 이용약관' }],
  },
  robots: {
    index: false,
    follow: false,
  },
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-muted/50 dark:bg-background flex flex-col">
      <Header />
      <main className="flex-1 max-w-3xl mx-auto p-6 animate-fade-in">
        <h1 className="text-2xl font-bold mb-6">이용약관</h1>

        <div className="prose prose-sm max-w-none space-y-6 text-muted-foreground">
          <section>
            <h2 className="text-lg font-semibold text-foreground">제1조 (목적)</h2>
            <p>
              이 약관은 입주해(이하 &quot;회사&quot;)가 제공하는 임대차 거래 확인·설명 지원 및 검증카드(Trust Card) 서비스(이하 &quot;서비스&quot;)의 이용과 관련하여 회사와 이용자(임차인, 임대인, 개업공인중개사 등) 간의 권리, 의무 및 책임 사항을 규정함을 목적으로 합니다.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">제2조 (용어의 정의)</h2>
            <ol className="list-decimal pl-4 space-y-1">
              <li>&quot;서비스&quot;란 회사가 제공하는 계약 전 보증금 안전 점검 도구, 증빙 근거 정리 및 거래단계별 조건부 최소공개 검증카드(Trust Card) 발급·회수·이력 관리 플랫폼을 말합니다.</li>
              <li>&quot;회원&quot;이란 본 약관에 동의하고 계정을 생성하여 서비스를 이용하는 자를 말합니다.</li>
              <li>&quot;검증카드(Trust Card)&quot;란 이용자가 제출·동의한 증빙 근거를 바탕으로 상태·근거·기준일·다음 행동을 거래단계별 최소 사실집합으로 정리한 확인 문서를 말합니다.</li>
              <li>&quot;DATA SCORE&quot;란 이용자 개인의 신용이 아닌, 제출된 증빙자료 자체의 출처 명확성·완전성·최신성·교차 일치성·검증 가능성을 정리한 객관적 자료 품질 지표를 말합니다.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">제3조 (서비스의 성격 및 법적 한계)</h2>
            <ol className="list-decimal pl-4 space-y-2">
              <li>
                <strong className="text-foreground">부동산 중개 대행 비해당 (공인중개사법 준수):</strong> 회사는 「공인중개사법」상 개업공인중개사 또는 중개보조원이 아니며, 부동산 매매·임대차의 알선·중개·계약 체결 대행 또는 계약 안전 보증을 수행하지 않습니다. 본 서비스는 거래 당사자 및 개업공인중개사의 계약 전 확인·설명 업무를 보조하는 정보 정리 도구입니다.
              </li>
              <li>
                <strong className="text-foreground">개인신용평가 비해당 (신용정보법 준수):</strong> 회사는 이용자 개인의 신용도·상환능력을 점수화하거나 개인신용평가를 수행하지 않습니다. 서비스 내 <code>DATA SCORE</code> 및 확인 결과는 제출된 증빙자료의 준비도·정합성만 표시하는 참고 정보이며, 계약 체결 여부에 대한 최종 판단 책임은 당사자에게 있습니다.
              </li>
              <li>
                <strong className="text-foreground">거래단계별 최소공개 및 원문 비공개 (개인정보보호법 준수):</strong> 회사는 원문 서류, 주민등록번호, 계좌번호 등 과도한 개인정보를 상대방 공개 대상에서 제외합니다. 거래단계·이용 목적·수신자 역할·열람 기간에 따라 이용자가 명시적으로 동의한 최소 사실(참/거짓 또는 구간값)만 암호화(AES-256-GCM)하여 제공합니다.
              </li>
              <li>
                <strong className="text-foreground">근거 변동 회수 및 이의제기·정정 절차:</strong> 검증카드의 기초가 되는 근거가 변경되거나 당사자의 회수 요청·이의제기가 접수된 경우, 회사는 기존 열람 권한을 즉시 회수(회수 장벽)하고 파생 결과 동결·재판정·정정본 발급(기존 이력 미삭제 보존 및 대체 연결) 및 기존 열람자 통지 절차를 운영합니다.
              </li>
              <li>
                <strong className="text-foreground">거래증명 기반 상호 평가 및 조작 방지:</strong> 거래 사후 상호 평가는 유효한 거래증명(계약 완료)이 연결된 당사자에 한해 작성할 수 있으며, 양측 제출 완료 또는 기한 만료 시 동시 공개됩니다. 반복·순환·집중도·공통식별자 기반의 이상관계가 탐지된 경우 회사는 해당 평가를 격리·제한할 수 있습니다.
              </li>
            </ol>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">제4조 (약관의 효력 및 변경)</h2>
            <p>
              본 약관은 서비스를 이용하고자 하는 모든 이용자에게 적용됩니다. 회사는 관련 법령을 위배하지 않는 범위에서 약관을 변경할 수 있으며, 변경 시 시행일 최소 7일 전(이용자에게 불리한 변경은 30일 전) 서비스 내 공지사항을 통해 고지합니다.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">제5조 (회원가입 및 이용자의 의무)</h2>
            <ol className="list-decimal pl-4 space-y-1">
              <li>회원가입은 이메일 또는 소셜 계정을 통해 가능하며, 일부 무료 점검 도구는 비로그인 상태로 이용할 수 있습니다.</li>
              <li>이용자는 정확한 사실과 본인이 적법한 권한을 보유한 자료만 제출해야 하며, 타인의 정보를 도용하거나 허위 서류를 제출할 경우 서비스 이용이 즉시 제한될 수 있습니다.</li>
              <li>이용자는 자신의 계정 정보 및 검증카드 공유 링크를 안전하게 관리할 책임이 있습니다.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">제6조 (서비스 제공·변경 및 탈퇴)</h2>
            <p>
              회사는 운영상·기술상 필요에 따라 서비스의 일부 또는 전부를 변경할 수 있으며, 중요한 변경은 사전에 공지합니다. 회원은 언제든지 서비스 내에서 탈퇴를 요청할 수 있으며 회사는 관련 법령 및{' '}
              <Link href="/privacy" className="underline text-foreground">
                개인정보처리방침
              </Link>
              에 따라 지체 없이 처리합니다. 허위 정보 등록, 타인 권리 침해, 법령·약관 위반 시 회원 자격이 제한될 수 있습니다.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">제7조 (면책 및 책임의 한계)</h2>
            <ol className="list-decimal pl-4 space-y-1">
              <li>회사는 천재지변, 통신 장애, 외부 공공 원천 시스템의 장애 등 불가항력으로 인한 서비스 중단에 대해 책임을 지지 않습니다.</li>
              <li>서비스가 제공하는 계산·점검 결과 및 검증카드는 이용자가 입력·제출한 자료와 기준일 시점의 확인 내역에 기초한 참고 도구이며, 등기부 미기재 권리나 사후 변동 등 모든 거래 위험의 부재를 보증하지 않습니다.</li>
              <li>회사는 임대차 계약의 당사자나 중개인이 아니므로, 이용자 간 계약 조건 합의, 대금 지급, 명도 등 실제 임대차 거래에서 발생하는 분쟁에 대하여 회사의 고의 또는 중대한 과실이 없는 한 책임을 부담하지 않습니다.</li>
            </ol>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground">제8조 (문의 및 이의제기 접수)</h2>
            <p>
              약관, 검증카드 오류 이의제기·정정 요청 및 서비스 이용 문의는 아래 공식 창구로 접수하실 수 있습니다.
            </p>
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
