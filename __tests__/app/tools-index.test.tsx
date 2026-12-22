import { expect, it, vi } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
vi.mock('@/components/layout/header', () => ({ Header: () => null }))
import ToolsPage, { metadata } from '@/app/tools/page'

const toolDirs = readdirSync(join(process.cwd(), 'app/tools')).filter((name) =>
  statSync(join(process.cwd(), 'app/tools', name)).isDirectory(),
)

it('lists every tool under app/tools so /tools is not a 404 and no tool is left out', () => {
  const html = renderToStaticMarkup(<ToolsPage />)
  expect(toolDirs.length).toBeGreaterThanOrEqual(7)
  for (const dir of toolDirs) expect(html).toContain(`href="/tools/${dir}"`)
})

it('keeps the canonical URL and avoids time claims in copy', () => {
  expect(metadata.alternates?.canonical).toBe('https://www.ipjuhae.com/tools')
  const html = renderToStaticMarkup(<ToolsPage />)
  expect(html).not.toMatch(/[0-9]+초/)
})
