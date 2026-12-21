import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { TOOLS } from '@/lib/tools-list'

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
