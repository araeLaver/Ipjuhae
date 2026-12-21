import type { Metadata } from 'next'
import Link from 'next/link'
import { Header } from '@/components/layout/header'
import { BrokerPilotForm } from '@/components/broker/broker-pilot-form'
import { BROKER_PILOT_JSONLD } from '@/lib/broker-pilot'
import {
  ShieldCheck,
  Lock,
  FileCheck2,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Scale,
} from 'lucide-react'

export const metadata: Metadata = {
  title: '공인중개사무소 안심중개 검증카드 파일럿',
  description:
    '계약금 지급·서명 직전 원본 서류를 넘기지 않고 최소 사실만 1장의 검증카드(Trust Card)로 공유하고, 공유한 링크는 언제든 회수할 수 있는 성남권 공인중개사무소 전용 확인·설명 지원 도구. 첫 1건 무료 체험.',
  alternates: { canonical: '/broker' },
  openGraph: {
    title: '공인중개사무소 전용 1장 검증카드 | 입주해 성남권 파일럿',
    description:
      '계약 전 확인·설명은 소장님이 하시고, 그 증거와 서류 통제는 입주해가 지켜드립니다. 첫 1건 무료 체험, 월 고정비 0원.',
    url: 'https://www.ipjuhae.com/broker',
  },
}

const PAIN_SOLUTIONS = [
  {
    icon: AlertTriangle,
    painTitle: '계약~잔금 권리변동 · 사후 분쟁 공방',
    painDesc:
      '계약 직후 임대인이 근저당을 추가하거나, 사후에 “확인·설명을 제대로 못 들었다”는 분쟁이 생길 때 입증 이력이 부족합니다.',
    solTitle: '확인 이력 기록 & 공유 링크 즉시 회수(특허 출원 중)',
    solDesc:
      '계약 직전 상태·근거·기준일을 1장의 검증카드로 기록하고, 공유한 링크는 언제든 회수해 더 이상 열리지 않게 할 수 있습니다. 등기부 자동 조회와 근저당 변동 감지·자동 차단은 준비 중입니다. 지금은 계약 전과 잔금일에 등기부를 각각 분석해 두 결과를 비교할 수 있습니다.',
  },
  {
    icon: Lock,
    painTitle: '신분증·급여명세서 카톡 보관 부담',
    painDesc:
      '임대인은 세입자 확인을 원하지만, 주민등록번호나 급여명세서 원본을 메신저로 주고받으면 개인정보 유출·보관 책임이 커집니다.',
    solTitle: '원문 서류 전송 제로 · 거래단계별 최소 공개',
    solDesc:
      '원문·주민번호·계좌번호는 공개 대상에서 제외하고, 수신자·목적·기간을 정한 최소 사실(참/거짓·구간값)만 AES-256-GCM으로 암호화 공유합니다.',
  },
  {
    icon: FileCheck2,
    painTitle: '깡통전세·HUG 126%·특약 상담 장기화',
    painDesc:
      '임차인 불안이 커 보증금 안전 확인과 필수 특약 조율에 상담 시간이 길어지고 계약 성사가 지연됩니다.',
    solTitle: '무료 확인 도구로 안심 중개소 신뢰 확보',
    solDesc:
      '등기부 분석(붙여넣은 등기부 텍스트나 사진 기준)·HUG 126% 계산·전월세 전환율·필수 특약 도구를 현장에서 바로 활용해, 계약 전 확인을 체계적으로 돕는 중개사무소로 차별화할 수 있습니다.',
  },
]

const LEGAL_PILLARS = [
  {
    law: '신용정보법 준수',
    detail: '사람의 신용을 절대 점수화하지 않으며, 제출 증빙 자체의 출처·완전성·최신성·일치성·검증가능성(DATA SCORE)만 정리합니다.',
  },
  {
    law: '개인정보보호법 준수',
    detail: '원문 서류·주민등록번호·계좌번호를 공개 대상에서 제외하고 항목·수신자·목적·기간별 최소 사실만 암호화 제공합니다.',
  },
  {
    law: '공인중개사법 준수',
    detail: '부동산 중개·계약 판단을 대행하지 않으며, 개업공인중개사의 확인·설명 업무를 보조하는 전용 도구임을 명확히 고지합니다.',
  },
  {
    law: '오판정 정정 & 회수 절차',
    detail: '이의제기 접수 → 재검토 → 정정본 발급(기존 이력 보존) 절차를 갖추고 있습니다. 정정 사실을 기존 열람자에게 알리는 기능은 준비 중입니다.',
  },
  {
    law: '평판 조작 방지',
    detail: '거래 관계가 확인된 임대인·임차인만 서로를 평가할 수 있고, 평가는 양쪽이 모두 쓰거나 14일이 지난 뒤 함께 공개됩니다. 의심스러운 평가 관계는 자동으로 격리합니다.',
  },
]

export default function BrokerPilotPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(BROKER_PILOT_JSONLD) }}
      />
      <Header />

      <main className="flex-1">
        {/* Hero */}
        <section className="border-b bg-slate-950 text-white">
          <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16 space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="rounded-full bg-blue-600 px-3 py-1 text-white">
                성남권(분당·판교·수정·중원) 파일럿 파트너 모집
              </span>
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-blue-100">
                특허 출원 중 · 제10-2026-0126389호
              </span>
            </div>

            <div className="space-y-3 max-w-3xl">
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                계약 직전 분쟁·개인정보 리스크를 막아주는
                <span className="block text-blue-300 mt-1">
                  공인중개사무소 전용 1장 검증카드
                </span>
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed border-l-2 border-sky-400 pl-3">
                <strong className="text-white">
                  “계약 전 확인·설명은 소장님이 하시고, 그 증거와 서류 통제는 입주해가 지켜드립니다.”
                </strong>{' '}
                임대인은 무료로 등록하고, 소장님은 필요한 계약 건에만 건별로 사용하는 분쟁 예방 확인 도구입니다.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href="#pilot-apply"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-500"
              >
                첫 1건 무료 체험 신청하기
                <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                href="/demo/trust-card"
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20"
              >
                검증카드 데모 체험(로그인 없이)
              </Link>
              <Link
                href="/check"
                className="inline-flex min-h-12 items-center rounded-xl border border-white/15 px-4 py-3 text-sm font-medium text-slate-200 hover:bg-white/10"
              >
                등기부 무료 분석
              </Link>
            </div>
          </div>
        </section>

        {/* Pain -> Solution */}
        <section className="mx-auto max-w-5xl px-4 py-12 space-y-6">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold">
              중개 현장에서 가장 부담되는 3가지, 한 장의 카드로 정리합니다
            </h2>
            <p className="text-sm text-muted-foreground">
              별도 프로그램 설치 없이 모바일·PC 웹에서 사용합니다. 중개사무소용 검증카드 발급은 파일럿 파트너와 함께 준비 중이며, 아래 무료 확인 도구는 지금 바로 쓸 수 있습니다.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {PAIN_SOLUTIONS.map((item) => {
              const Icon = item.icon
              return (
                <div key={item.painTitle} className="rounded-2xl border bg-card p-5 space-y-4">
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-2 py-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                      <Icon className="h-3.5 w-3.5" />
                      현장 고민
                    </span>
                    <h3 className="text-base font-bold">{item.painTitle}</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">{item.painDesc}</p>
                  </div>
                  <div className="border-t pt-3 space-y-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      입주해 해결
                    </span>
                    <p className="text-sm font-bold text-foreground">{item.solTitle}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{item.solDesc}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* Pricing / Pilot terms */}
        <section className="border-y bg-muted/30">
          <div className="mx-auto max-w-5xl px-4 py-12 space-y-6">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold">
                성남권 파일럿 파트너 특별 조건
              </h2>
              <p className="text-sm text-muted-foreground">
                카드를 만드는 쪽(임대인)이 아니라, 계약마다 확인·설명을 반복하는 중개 현장에서 부담 없이 써보고 결정하실 수 있게 설계했습니다.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border bg-card p-5 text-center space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">임대인 자료 제출·선택 공개</p>
                <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">전액 무료</p>
                <p className="text-xs text-muted-foreground">집주인 설득 부담 0원</p>
              </div>
              <div className="rounded-2xl border bg-card p-5 text-center space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">소장님 첫 1건 실계약 체험</p>
                <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">1건 무료</p>
                <p className="text-xs text-muted-foreground">실제 계약에 써보시고 가치 판단</p>
              </div>
              <div className="rounded-2xl border-2 border-primary bg-card p-5 text-center space-y-1.5">
                <p className="text-xs font-semibold text-primary">2건째부터 파일럿 특별가</p>
                <p className="text-2xl font-extrabold text-primary">건당 9,900원</p>
                <p className="text-xs text-muted-foreground">월 고정비·약정 없음 · 계약 1건 = 카드 1매</p>
              </div>
            </div>
          </div>
        </section>

        {/* Legal Compliance 5 Pillars */}
        <section className="mx-auto max-w-5xl px-4 py-12 space-y-6">
          <div className="flex items-start gap-3">
            <Scale className="h-6 w-6 shrink-0 text-primary mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold">
                법률·규제 준수를 전제로 설계했습니다
              </h2>
              <p className="text-sm text-muted-foreground">
                신용정보법·개인정보보호법·공인중개사법 5대 쟁점을 서비스 구조와 약관·동의 절차에 반영하고 있습니다.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {LEGAL_PILLARS.map((pillar) => (
              <div key={pillar.law} className="rounded-xl border bg-card p-4 space-y-1.5">
                <p className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                  <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                  {pillar.law}
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">{pillar.detail}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <Link href="/terms" className="underline hover:text-foreground">
              이용약관 (비중개·비신용평가 명시)
            </Link>
            <Link href="/privacy" className="underline hover:text-foreground">
              개인정보처리방침 (원문 비공개·최소수집)
            </Link>
          </div>
        </section>

        {/* Application Form */}
        <section id="pilot-apply" className="border-t bg-muted/20">
          <div className="mx-auto max-w-3xl px-4 py-12 space-y-6">
            <BrokerPilotForm />
          </div>
        </section>
      </main>
    </div>
  )
}
