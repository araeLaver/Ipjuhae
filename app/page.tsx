import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { getHomeContent } from '@/lib/home-content'
import { PolicyNewsLatest } from '@/components/policy-news'
import { HOME_TITLE } from '@/lib/site-metadata'
import { ApexBackupNotice } from '@/components/apex-backup-notice'
import { HomeReturnLinks } from '@/components/home-return-links'
import { TesterBanner } from '@/components/tester-banner'
import { calculateDepositRisk, type RiskLevel } from '@/lib/deposit-risk'
import { TOOLS } from '@/lib/tools-list'

// Always read the current public content; a build-time DB failure must not freeze the home.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: HOME_TITLE,
  description:
    '가입 없이 보증금을 점검하고 후보 집을 비교하세요. 계약 전 확인할 일과 최신 주거 정책소식을 한곳에서 확인할 수 있습니다.',
  alternates: { canonical: '/' },
}

/**
 * 결과 예시. 설명 대신 실제 계산 결과를 미리 보여준다.
 * 숫자를 지어내지 않도록 /check 와 같은 계산 함수로 만든다.
 */
const EXAMPLE_INPUT = {
  marketPriceManwon: 40000,
  depositManwon: 26000,
  mortgageMaxManwon: 0,
  priorDepositsManwon: 0,
}
const example = calculateDepositRisk(EXAMPLE_INPUT)
const EXAMPLE_BAR: Record<RiskLevel, string> = {
  safe: 'bg-emerald-600',
  caution: 'bg-amber-500',
  danger: 'bg-orange-600',
  critical: 'bg-red-600',
}

export default async function HomePage() {
  const { status, series, questions, guideCount } = await getHomeContent()
  const examplePct = Math.round(example.burdenRatio * 100)
  return (
    <>
      <Header />
      <TesterBanner variant="compact" />
      <main className="bg-background">
        {/* 첫 화면: 문장 하나, 버튼 하나, 결과 예시 하나. */}
        <section className="mx-auto max-w-xl px-5 pb-10 pt-10 sm:pt-14">
          <h1 className="text-balance text-3xl font-bold leading-snug tracking-tight sm:text-4xl">
            이 집, 보증금 돌려받을 수 있을까?
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            시세와 보증금, 두 숫자만 넣으면 계산합니다. 가입하지 않아도 됩니다.
          </p>
          <Link
            href="/check?from=home"
            className="mt-6 flex min-h-14 items-center justify-center rounded-xl bg-primary px-6 text-base font-bold text-primary-foreground hover:opacity-90"
          >
            보증금 점검 시작
          </Link>

          <figure
            aria-label="결과 예시"
            className="mt-6 rounded-2xl border bg-card p-5"
          >
            <figcaption className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
              <span className="font-bold">결과 예시</span>
              <span>시세 4억 · 보증금 2억 6천만</span>
            </figcaption>
            <p className="mt-3 text-[17px] font-bold leading-snug">{example.headline}</p>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div
                className={`h-full rounded-full ${EXAMPLE_BAR[example.level]}`}
                style={{ width: `${Math.min(examplePct, 100)}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              시세 대비 보증금과 선순위 채권 합계 {examplePct}%. 60%, 80%, 90%를 넘을 때마다 위험이 커집니다.
            </p>
          </figure>

          <ApexBackupNotice />
          <HomeReturnLinks />
        </section>

        <section aria-labelledby="home-tools" className="border-t-8 border-muted">
          <div className="mx-auto max-w-xl px-5 py-8">
            <div className="flex items-baseline justify-between">
              <h2 id="home-tools" className="text-lg font-bold">
                무료 도구
              </h2>
              <Link
                href="/tools"
                className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
              >
                전체 보기
              </Link>
            </div>
            <ul className="mt-2 divide-y border-y">
              {TOOLS.map((tool) => (
                <li key={tool.href}>
                  <Link
                    href={tool.href}
                    className="flex min-h-16 items-center gap-3 py-3 hover:text-primary"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{tool.name}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {tool.summary}
                      </span>
                    </span>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="home-more" className="mx-auto max-w-xl px-5 pb-10">
          <h2 id="home-more" className="text-lg font-bold">
            더 알아보기
          </h2>
          <div className="mt-3">
            <PolicyNewsLatest />
          </div>

          <div id="guides" className="mt-5 scroll-mt-24">
            <p className="text-xs font-semibold text-muted-foreground">
              계약 전 읽을 것{guideCount > 0 ? ` ${guideCount}편` : ''}
            </p>
            {series.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">
                안내 글을 불러오지 못했습니다.{' '}
                <Link href="/community" className="underline underline-offset-4">
                  게시판에서 확인하기
                </Link>
              </p>
            ) : (
              <ul className="divide-y border-b">
                {series.map((s) => (
                  <li key={s.key}>
                    <details className="group">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[15px]">
                        <span>
                          {s.title}{' '}
                          <span className="text-sm text-muted-foreground">
                            {s.posts.length}편
                          </span>
                        </span>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                          aria-hidden="true"
                        />
                      </summary>
                      <ol className="pb-3">
                        {s.posts.map((p) => (
                          <li key={p.id}>
                            <Link
                              href={`/community/${p.id}`}
                              className="flex min-h-11 items-center gap-3 text-sm hover:text-primary"
                            >
                              <span className="w-5 text-xs tabular-nums text-muted-foreground">
                                {p.episode}
                              </span>
                              {p.subject}
                            </Link>
                          </li>
                        ))}
                      </ol>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <ul className="divide-y border-b">
            <li>
              <Link
                href="/policy"
                className="flex min-h-12 items-center justify-between gap-3 text-[15px] hover:text-primary"
              >
                전세 제도 한눈에 보기
                <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link
                href="/demo/trust-card"
                className="flex min-h-12 items-center justify-between gap-3 text-[15px] hover:text-primary"
              >
                Trust Card 체험 (특허 출원 중)
                <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          </ul>

          <div className="mt-8">
            <div className="flex items-baseline justify-between">
              <h3 className="text-base font-bold">계약 전에 물어보는 곳</h3>
              <Link
                href="/community"
                className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground"
              >
                게시판으로 이동
              </Link>
            </div>
            {status === 'error' ? (
              <p className="py-3 text-sm text-muted-foreground">
                질문을 불러오지 못했습니다. 잠시 후 다시 열어주세요.
              </p>
            ) : questions.length === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">
                아직 올라온 질문이 없습니다.{' '}
                <Link
                  href="/community#ask"
                  className="font-semibold text-foreground underline underline-offset-4"
                >
                  질문 남기기
                </Link>
              </p>
            ) : (
              <ul className="divide-y border-y">
                {questions.slice(0, 3).map((q) => (
                  <li key={q.id}>
                    <Link
                      href={`/community/${q.id}`}
                      className="flex min-h-12 items-center justify-between gap-3 py-2 hover:text-primary"
                    >
                      <span className="text-sm font-medium">{q.title}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        댓글 {q.comment_count}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <footer className="border-t bg-muted/20">
          <div className="mx-auto max-w-5xl px-4 py-8">
            <nav
              aria-label="서비스 안내"
              className="flex flex-wrap gap-x-5 gap-y-3 text-xs text-muted-foreground"
            >
              {[
                ['/service', '서비스·요금·문의'],
                ['/broker', '공인중개사 파일럿'],
                ['/check', '보증금 점검'],
                ['/tools', '무료 도구'],
                ['/policy/news', '정책소식'],
                ['/policy', '전세 제도'],
                ['/community', '커뮤니티'],
                ['/install', '모바일 이용'],
                ['/login', '로그인'],
                ['/privacy', '개인정보처리방침'],
                ['/terms', '이용약관'],
              ].map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  className="inline-flex min-h-11 items-center hover:text-foreground"
                >
                  {label}
                </Link>
              ))}
            </nav>
            <p className="mt-4 max-w-3xl text-xs leading-relaxed text-muted-foreground">
              입주해는 계약 판단을 대신하지 않습니다. 직접 확인한 숫자로
              계산하며, 등기부에 적히지 않는 위험도 있습니다. 계약 전에는 최신
              등기부와 공식 기준을 확인하세요.
            </p>
          </div>
        </footer>
      </main>
    </>
  )
}
