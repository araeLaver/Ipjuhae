import { beforeEach, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

const { query } = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('@/lib/db', () => ({ query }))

import AdminAnalyticsPage from '@/app/admin/analytics/page'

const isToolQuery = (sql: string) => sql.includes("properties->>'tool'")

beforeEach(() => {
  query.mockReset()
})

/** 도구 행에서 숫자 칸만 뽑는다. */
function cells(html: string, label: string): string[] {
  const row = html.split('<tr').find((part) => part.includes(`>${label}</td>`)) ?? ''
  return [...row.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].slice(1).map((m) => m[1])
}

it('도구별 건수를 보여주고 기록이 없는 도구는 0으로 둔다', async () => {
  query.mockImplementation(async (sql: string) =>
    isToolQuery(sql)
      ? [
          { tool: 'hug_check', results: '1234', clicks: '56' },
          { tool: null, results: '999', clicks: '999' },
        ]
      : []
  )
  const html = renderToStaticMarkup(await AdminAnalyticsPage())

  expect(cells(html, 'HUG 126% 계산기')).toEqual(['1,234', '56'])
  expect(cells(html, '복비 계산기')).toEqual(['0', '0'])
  expect(html).not.toContain('999')
})

it('도구 집계만 실패하면 0건으로 보이지 않고 나머지 화면은 그대로 나온다', async () => {
  query.mockImplementation(async (sql: string) => {
    if (isToolQuery(sql)) throw new Error('offline')
    return []
  })
  const html = renderToStaticMarkup(await AdminAnalyticsPage())

  expect(html).toContain('도구 집계를 불러오지 못했습니다')
  expect(html).not.toContain('복비 계산기')
  expect(html).toContain('전체 이벤트 누적')
})

it('탭 세션 전환율과 사전 신청 제출을 비율과 분수로 보여준다', async () => {
  query.mockImplementation(async (sql: string) => {
    if (sql.includes('WITH s AS')) return [{ sessions: '200', started: '100', result: '80', saved: '20', returning: '50' }]
    if (sql.includes("'waitlist_submitted'")) return [{ interest: 'broker_pilot', count: '3' }]
    return []
  })
  const html = renderToStaticMarkup(await AdminAnalyticsPage())
  expect(html).toContain('탭 세션 기준 전환율')
  expect(html).toContain('80%')
  expect(html).toContain('80 / 100')
  expect(html).toContain('25%')
  expect(html).toContain('중개사 파일럿 신청 · 3건')
})

it('세션 집계가 실패하면 0으로 보이지 않고 알린다', async () => {
  query.mockImplementation(async (sql: string) => {
    if (sql.includes('WITH s AS')) throw new Error('offline')
    return []
  })
  const html = renderToStaticMarkup(await AdminAnalyticsPage())
  expect(html).toContain('세션 집계를 불러오지 못했습니다')
})

