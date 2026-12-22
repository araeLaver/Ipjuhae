import Link from 'next/link'
import { getPolicyNewsSnapshot, readPolicyNews } from '@/lib/policy-news-store'
import { PolicyNewsFeed } from './policy-news-feed'

export async function PolicyNews({ compact = false }: { compact?: boolean }) {
  return <PolicyNewsFeed initialSnapshot={await getPolicyNewsSnapshot()} compact={compact} />
}

/**
 * 홈용: 가장 최근 발표 한 건만 한 줄로 보여준다. 목록과 수집 상태는 /policy/news 에 있다.
 * 불러온 소식이 없으면 아무것도 그리지 않는다.
 */
export async function PolicyNewsLatest() {
  const latest = (await readPolicyNews(1))[0]
  if (!latest) return null
  const [, month, day] = latest.approvedAt.split('-').map(Number)
  return (
    <div className="rounded-xl bg-muted/60 p-4">
      <p className="text-xs text-muted-foreground">
        최근 정책 소식 · {month}월 {day}일{latest.ministry ? ` · ${latest.ministry}` : ''}
      </p>
      <Link
        href="/policy/news"
        className="mt-1.5 block text-[15px] font-medium leading-relaxed hover:text-primary"
      >
        {latest.title}
      </Link>
    </div>
  )
}
