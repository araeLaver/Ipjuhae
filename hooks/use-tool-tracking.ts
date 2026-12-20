'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { track } from '@/lib/analytics-client'
import type { ToolKey } from '@/lib/analytics-events'
import { getAttribution } from '@/lib/attribution'

/**
 * 무료 도구(/tools/*) 이용 측정.
 *
 * 결과 조회는 사용자가 도구를 조작했고(`markUsed`) 유효한 결과가 있을 때
 * 화면당 한 번만 보낸다. 기본값으로 결과가 미리 보이는 도구가 많아서,
 * 화면을 연 것만으로 세면 방문 수와 같아진다.
 *
 * 금액 같은 입력값은 인자로 받지 않는다. 보낼 수 있는 길을 만들지 않기 위해서다.
 */
export function useToolTracking(tool: ToolKey, hasResult: boolean) {
  const [used, setUsed] = useState(false)
  const sent = useRef(false)

  useEffect(() => {
    if (!used || !hasResult || sent.current) return
    sent.current = true
    track('tool_result_viewed', { properties: { surface: 'web', tool, ...getAttribution() } })
  }, [used, hasResult, tool])

  const markUsed = useCallback(() => setUsed(true), [])
  const trackCta = useCallback(() => {
    track('tool_cta_clicked', { properties: { surface: 'web', tool } })
  }, [tool])

  return { markUsed, trackCta }
}
