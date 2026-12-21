'use client'

import { useState } from 'react'
import { track } from '@/lib/analytics-client'
import Link from 'next/link'
import { CheckCircle2, Mail, ShieldCheck } from 'lucide-react'
import {
  BROKER_PILOT_REGIONS,
  validateBrokerPilotInput,
  type BrokerPilotFormInput,
} from '@/lib/broker-pilot'

export function BrokerPilotForm() {
  const [form, setForm] = useState<BrokerPilotFormInput>({
    officeName: '',
    region: BROKER_PILOT_REGIONS[0],
    phone: '',
    email: '',
    consent: false,
    nonBrokerageAck: false,
  })
  const [errors, setErrors] = useState<Partial<Record<keyof BrokerPilotFormInput, string>>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setServerError(null)

    const validation = validateBrokerPilotInput(form)
    setErrors(validation.errors)
    if (!validation.valid) return

    setSubmitting(true)
    try {
      const response = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_type: 'broker',
          name: validation.formattedName,
          phone: validation.normalizedPhone,
          email: validation.normalizedEmail,
          consent: true,
          utm_source: 'broker_pilot',
          utm_medium: 'web_broker_page',
          utm_campaign: 'seongnam_free_1',
        }),
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        if (response.status === 409) {
          setServerError(
            `${data.error || '이미 신청하신 연락처 또는 이메일입니다.'} 급하신 경우 공식 이메일(ipjuhae.official@gmail.com)로 연락 주시면 우선 안내해 드립니다.`
          )
        } else {
          setServerError(data.error || '신청 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.')
        }
        return
      }

      track('waitlist_submitted', { properties: { interest: 'broker_pilot', surface: 'web' } })
      setSubmitted(true)
    } catch {
      setServerError('네트워크 연결을 확인한 뒤 다시 시도해주세요.')
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div
        role="status"
        className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/70 p-6 dark:bg-emerald-950/30 space-y-4"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-foreground">
              첫 1건 무료 체험 신청이 접수되었습니다
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              영업일 기준 당일 내에 대표자(김다운)가 직접 연락드려 1분 만에 첫 계약 건 세팅을 도와드립니다.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/demo/trust-card"
            className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            검증카드(특허 출원 중) 10초 먼저 체험하기 →
          </Link>
          <a
            href="mailto:ipjuhae.official@gmail.com"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border bg-background px-4 py-2 text-sm font-semibold hover:bg-muted"
          >
            <Mail className="h-4 w-4" />
            이메일 문의 ipjuhae.official@gmail.com
          </a>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-2xl border bg-card p-6 shadow-sm space-y-5"
    >
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <ShieldCheck className="h-3.5 w-3.5" />
          성남권 선착순 20개 사무소 · 월 고정비 0원
        </div>
        <h3 className="text-xl font-bold">첫 1건 실계약 무료 체험 신청</h3>
        <p className="text-sm text-muted-foreground">
          임대인 자료 제출은 무료이며, 소장님 첫 1건 체험 후 가치가 있을 때만 2건째부터 건당 9,900원으로 이용하실 수 있습니다.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="broker-office-name" className="block text-sm font-semibold">
            공인중개사무소명 <span className="text-destructive">*</span>
          </label>
          <input
            id="broker-office-name"
            type="text"
            value={form.officeName}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, officeName: e.target.value }))
              setErrors((prev) => ({ ...prev, officeName: undefined }))
            }}
            placeholder="예: 판교안심공인중개사사무소"
            className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            required
          />
          {errors.officeName && (
            <p className="text-xs text-destructive">{errors.officeName}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="broker-region" className="block text-sm font-semibold">
            주요 중개 지역 <span className="text-destructive">*</span>
          </label>
          <select
            id="broker-region"
            value={form.region}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, region: e.target.value }))
              setErrors((prev) => ({ ...prev, region: undefined }))
            }}
            className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          >
            {BROKER_PILOT_REGIONS.map((region) => (
              <option key={region} value={region}>
                {region}
              </option>
            ))}
          </select>
          {errors.region && <p className="text-xs text-destructive">{errors.region}</p>}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="broker-phone" className="block text-sm font-semibold">
            담당자 휴대폰 번호 <span className="text-destructive">*</span>
          </label>
          <input
            id="broker-phone"
            type="tel"
            inputMode="tel"
            value={form.phone}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, phone: e.target.value }))
              setErrors((prev) => ({ ...prev, phone: undefined }))
            }}
            placeholder="010-1234-5678"
            className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            required
          />
          {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="broker-email" className="block text-sm font-semibold">
            이메일 <span className="text-destructive">*</span>
          </label>
          <input
            id="broker-email"
            type="email"
            value={form.email}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, email: e.target.value }))
              setErrors((prev) => ({ ...prev, email: undefined }))
            }}
            placeholder="office@example.com"
            className="w-full min-h-11 rounded-lg border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            required
          />
          {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
        </div>
      </div>

      <div className="space-y-2.5 rounded-xl border bg-muted/40 p-4 text-xs leading-relaxed">
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={form.consent}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, consent: e.target.checked }))
              setErrors((prev) => ({ ...prev, consent: undefined }))
            }}
            className="mt-0.5 h-4 w-4 rounded border-input text-primary focus:ring-primary"
          />
          <span>
            <strong className="text-destructive">[필수]</strong> 파일럿 안내 및 초기 1건 세팅 지원을 위해 사무소명·지역·연락처·이메일을 수집·이용하는 것에 동의합니다. (목적 달성 또는 철회 시 지체 없이 파기 ·{' '}
            <Link href="/privacy" target="_blank" className="underline text-primary">
              개인정보처리방침 보기
            </Link>
            )
          </span>
        </label>
        {errors.consent && <p className="text-xs text-destructive pl-6">{errors.consent}</p>}

        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={form.nonBrokerageAck}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, nonBrokerageAck: e.target.checked }))
              setErrors((prev) => ({ ...prev, nonBrokerageAck: undefined }))
            }}
            className="mt-0.5 h-4 w-4 rounded border-input text-primary focus:ring-primary"
          />
          <span>
            <strong className="text-destructive">[필수]</strong> 입주해는 부동산 중개 대행이나 개인신용평가를 수행하지 않으며, 개업공인중개사의 확인·설명 업무를 돕는 도구임을 확인했습니다. (
            <Link href="/terms" target="_blank" className="underline text-primary">
              이용약관 보기
            </Link>
            )
          </span>
        </label>
        {errors.nonBrokerageAck && (
          <p className="text-xs text-destructive pl-6">{errors.nonBrokerageAck}</p>
        )}
      </div>

      {serverError && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {serverError}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-60"
        >
          {submitting ? '신청 접수 중...' : '첫 1건 무료 체험 신청하기'}
        </button>
        <p className="text-xs text-muted-foreground">
          이메일 문의:{' '}
          <a
            href="mailto:ipjuhae.official@gmail.com"
            className="font-semibold text-foreground underline"
          >
            ipjuhae.official@gmail.com
          </a>
        </p>
      </div>
    </form>
  )
}
