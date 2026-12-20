import Link from 'next/link'
import { MessageCircle, ArrowRight, ShieldCheck } from 'lucide-react'

export type ToolQuestionKey = 'renewal-5pct' | 'move-out' | 'broker-fee' | 'rent-convert'

interface AskCommunityCtaProps {
  toolKey: ToolQuestionKey
  heading?: string
  description?: string
  /** 다음 행동 링크를 누를 때 호출된다 (도구 이용 측정용) */
  onAction: () => void
}

export function AskCommunityCta({
  toolKey,
  heading = '내 조건, 이대로 진행해도 괜찮을까요?',
  description = '가입 없이 익명으로 상황을 올려 다른 세입자·임대인·중개사의 경험과 의견을 들어보세요. 주소·연락처 등 개인정보는 적지 않으셔도 됩니다.',
  onAction,
}: AskCommunityCtaProps) {
  return (
    <section className="rounded-2xl border bg-primary/5 p-5 sm:p-6 space-y-3">
      <div className="flex items-start gap-3">
        <MessageCircle className="h-5 w-5 shrink-0 text-primary mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-foreground">{heading}</h2>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            {description}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2.5 pt-1">
        <Link
          href={`/community#ask=tool-${toolKey}`}
          onClick={onAction}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs sm:text-sm font-bold text-primary-foreground hover:opacity-90"
        >
          익명으로 질문 올리기
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <Link
          href="/check"
          onClick={onAction}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border bg-background px-4 py-2 text-xs sm:text-sm font-semibold hover:bg-muted"
        >
          <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
          등기부·보증금 10초 점검
        </Link>
        <Link
          href="/broker"
          onClick={onAction}
          className="inline-flex min-h-11 items-center rounded-xl border bg-background px-4 py-2 text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted"
        >
          중개사 안심중개 파일럿 →
        </Link>
      </div>
    </section>
  )
}
