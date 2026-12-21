import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Header } from '@/components/layout/header'

/**
 * 무료 도구 모음. /tools 로 들어온 사람이 404를 보지 않게 한다.
 *
 * 도구마다 카드를 따로 세우지 않고 구분선 있는 목록 한 덩어리로 둔다.
 * 이름과 한 줄 설명만 두고, 라벨이나 강조색은 쓰지 않는다.
 */
export const metadata: Metadata = {
  title: '무료 도구 모음',
  description:
    '보증보험 한도, 필수 특약, 계약 당일 체크, 전월세 전환, 재계약 5% 상한, 퇴실 원상복구, 중개보수를 가입 없이 계산하고 확인하세요.',
  openGraph: {
    title: '무료 도구 모음 | 입주해',
    description: '계약 전후에 필요한 계산과 확인을 가입 없이 해 보세요.',
    url: 'https://www.ipjuhae.com/tools',
    siteName: '입주해',
    locale: 'ko_KR',
    type: 'website',
  },
  alternates: { canonical: 'https://www.ipjuhae.com/tools' },
}

const TOOLS: ReadonlyArray<{ href: string; name: string; summary: string }> = [
  {
    href: '/tools/hug-check',
    name: 'HUG 전세보증보험 한도',
    summary: '공시가격 126%, 시세 90% 기준으로 가입 가능한 보증금을 계산합니다.',
  },
  {
    href: '/tools/special-terms',
    name: '전세 필수 특약',
    summary: '근저당, 보증보험, 전세대출 조건에 맞는 특약 문구를 만듭니다.',
  },
  {
    href: '/tools/contract-day',
    name: '계약 당일 체크',
    summary: '계약금 송금 전부터 잔금일 전입신고까지 15개 항목을 순서대로 확인합니다.',
  },
  {
    href: '/tools/rent-convert',
    name: '전월세 전환',
    summary: '전세를 월세로, 월세를 전세로 바꿀 때 적정 금액을 계산합니다.',
  },
  {
    href: '/tools/renewal-5pct',
    name: '재계약 5% 상한',
    summary: '집주인이 요구한 인상액이 5% 상한을 넘는지 확인합니다.',
  },
  {
    href: '/tools/move-out',
    name: '퇴실 원상복구',
    summary: '벽지, 장판, 청소비 같은 항목을 누가 부담하는지 기준을 봅니다.',
  },
  {
    href: '/tools/broker-fee',
    name: '중개보수 상한',
    summary: '법정 복비 상한과 월세 연말정산 환급액을 계산합니다.',
  },
]

export default function ToolsPage() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="mx-auto w-full max-w-xl px-4 py-10 sm:py-14">
        <h1 className="text-2xl font-bold tracking-tight">무료 도구</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          계약 전후에 필요한 계산과 확인을 가입 없이 할 수 있습니다.
        </p>
        <ul className="mt-8 divide-y border-y">
          {TOOLS.map((tool) => (
            <li key={tool.href}>
              <Link
                href={tool.href}
                className="flex items-center gap-3 py-4 transition-colors hover:text-primary"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{tool.name}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{tool.summary}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
