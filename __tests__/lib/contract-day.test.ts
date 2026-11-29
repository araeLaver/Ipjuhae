import { describe, it, expect } from 'vitest'
import {
  CONTRACT_CHECK_ITEMS,
  CONTRACT_PHASES,
  buildChecklistSummaryText,
  summarizeChecklistProgress,
} from '@/lib/contract-day'
import { CONTRACT_DAY_JSONLD } from '@/lib/seo-jsonld'
import { isDemoIsolatedPath } from '@/lib/demo-isolation'

describe('contract-day checklist', () => {
  it('defines 4 ordered phases and 15 unique checklist items', () => {
    expect(CONTRACT_PHASES).toHaveLength(4)
    expect(CONTRACT_CHECK_ITEMS).toHaveLength(15)

    const ids = new Set(CONTRACT_CHECK_ITEMS.map((item) => item.id))
    expect(ids.size).toBe(15)

    const phaseIds = new Set(CONTRACT_PHASES.map((phase) => phase.id))
    for (const item of CONTRACT_CHECK_ITEMS) {
      expect(phaseIds.has(item.phase)).toBe(true)
    }
  })

  it('summarizes checklist progress and critical item completion accurately', () => {
    const empty = summarizeChecklistProgress(new Set())
    expect(empty.total).toBe(15)
    expect(empty.checked).toBe(0)
    expect(empty.percent).toBe(0)
    expect(empty.criticalTotal).toBeGreaterThan(0)
    expect(empty.criticalChecked).toBe(0)

    const partial = summarizeChecklistProgress(
      new Set(['registry-same-day', 'owner-id-match', 'defect-photos'])
    )
    expect(partial.checked).toBe(3)
    expect(partial.criticalChecked).toBe(2)
    expect(partial.percent).toBe(20)

    const all = summarizeChecklistProgress(new Set(CONTRACT_CHECK_ITEMS.map((i) => i.id)))
    expect(all.checked).toBe(15)
    expect(all.criticalChecked).toBe(all.criticalTotal)
    expect(all.percent).toBe(100)
  })

  it('builds a copyable summary with checked/unchecked markers and URL', () => {
    const text = buildChecklistSummaryText(new Set(['registry-same-day', 'movein-and-fixed-date']))
    expect(text).toContain('[입주해 전월세 계약 당일 체크시트]')
    expect(text).toContain('[v] (필수) 등기부등본 계약 당일 직접 재발급 확인')
    expect(text).toContain('[v] (필수) 당일 전입신고 + 확정일자 완료 (주택임대차 신고)')
    expect(text).toContain('[ ] (필수) 잔금 송금 10분 전 등기부등본 최종 재발급')
    expect(text).toContain('https://www.ipjuhae.com/tools/contract-day')
  })

  it('exports valid WebApplication + FAQPage JSON-LD for /tools/contract-day', () => {
    expect(CONTRACT_DAY_JSONLD['@context']).toBe('https://schema.org')
    expect(CONTRACT_DAY_JSONLD['@graph']).toHaveLength(2)

    const [webApp, faqPage] = CONTRACT_DAY_JSONLD['@graph']
    expect(webApp['@type']).toBe('WebApplication')
    expect(webApp.url).toBe('https://www.ipjuhae.com/tools/contract-day')
    expect(faqPage['@type']).toBe('FAQPage')
    expect(Array.isArray(faqPage.mainEntity)).toBe(true)
    expect(faqPage.mainEntity?.length ?? 0).toBeGreaterThanOrEqual(3)
  })

  it('treats /demo/trust-card as a demo-isolated route', () => {
    expect(isDemoIsolatedPath('/demo/trust-card')).toBe(true)
    expect(isDemoIsolatedPath('/tools/contract-day')).toBe(false)
  })
})
