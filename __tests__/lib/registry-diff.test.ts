import { describe, expect, it } from 'vitest'
import { parseRegistryText, type RegistryParseResult } from '@/lib/registry-parser'
import {
  REGISTRY_BASELINE_KEY,
  decodeRegistrySnapshot,
  diffRegistry,
  encodeRegistrySnapshot,
  isComparableResult,
  loadRegistryBaseline,
  saveRegistryBaseline,
  toRegistrySnapshot,
  type RegistrySnapshot,
} from '@/lib/registry-diff'

const NOW = new Date('2026-12-01T03:00:00Z')

const snap = (
  mortgageMaxManwon: number,
  flagCodes: RegistrySnapshot['flagCodes'] = [],
): RegistrySnapshot => ({
  version: 1,
  checkedAt: NOW.toISOString(),
  mortgageMaxManwon,
  flagCodes,
})

const fromText = (text: string) => toRegistrySnapshot(parseRegistryText(text), text, NOW)

describe('diffRegistry', () => {
  it('근저당이 늘면 증가와 차액을 돌려준다', () => {
    const before = fromText('【을구】 1 근저당권설정 채권최고액 금 120,000,000원')
    const after = fromText(
      ['【을구】 1 근저당권설정 채권최고액 금 120,000,000원', '2 근저당권설정 채권최고액 금 30,000,000원'].join('\n'),
    )
    expect(diffRegistry(before, after)).toMatchObject({
      comparable: true,
      mortgageBeforeManwon: 12000,
      mortgageAfterManwon: 15000,
      mortgageDeltaManwon: 3000,
      mortgageChange: 'increased',
      hasChanges: true,
    })
  })

  it('근저당이 줄면 감소로 표시한다', () => {
    expect(diffRegistry(snap(15000), snap(12000))).toMatchObject({
      mortgageDeltaManwon: -3000,
      mortgageChange: 'decreased',
      hasChanges: true,
    })
  })

  it('근저당이 모두 말소되면(0원) 말소로 표시한다', () => {
    const before = fromText('【을구】 1 근저당권설정 채권최고액 금 120,000,000원')
    const after = fromText('【을구】 1 근저당권말소 채권최고액 금 120,000,000원 (말소됨)')
    expect(after).not.toBeNull()
    expect(diffRegistry(before, after)).toMatchObject({
      comparable: true,
      mortgageAfterManwon: 0,
      mortgageDeltaManwon: -12000,
      mortgageChange: 'cleared',
    })
  })

  it('위험 신호가 추가되거나 사라지면 각각 돌려준다', () => {
    const before = fromText('【갑구】 1 소유권이전 신탁등기 수탁자 ○○신탁')
    const after = fromText('【갑구】 2 가압류 채권자 ○○캐피탈')
    const diff = diffRegistry(before, after)
    expect(diff).toMatchObject({
      comparable: true,
      mortgageChange: 'same',
      addedFlags: ['provisional_seizure'],
      removedFlags: ['trust'],
      hasChanges: true,
    })
  })

  it('같은 결과끼리는 달라진 항목이 없다', () => {
    expect(diffRegistry(snap(12000, ['trust']), snap(12000, ['trust']))).toMatchObject({
      comparable: true,
      mortgageChange: 'same',
      addedFlags: [],
      removedFlags: [],
      hasChanges: false,
    })
  })

  it('한쪽이라도 없거나 형식이 틀리면 비교할 수 없다', () => {
    expect(diffRegistry(null, snap(1))).toEqual({ comparable: false })
    expect(diffRegistry(snap(1), null)).toEqual({ comparable: false })
    const broken = { ...snap(1), mortgageMaxManwon: -5 }
    expect(diffRegistry(broken, snap(1))).toEqual({ comparable: false })
  })
})

describe('분석 실패와 빈 결과', () => {
  it('등기부로 보이지 않는 텍스트에서 아무것도 못 읽으면 저장·비교할 수 없다', () => {
    const text = '안녕하세요 오늘 날씨가 좋네요'
    expect(isComparableResult(parseRegistryText(text), text)).toBe(false)
    expect(fromText(text)).toBeNull()
  })

  it('사진 분석이 빈 결과면 원문을 볼 수 없으므로 비교할 수 없다', () => {
    const empty: RegistryParseResult = {
      mortgageMaxManwon: 0,
      mortgageEntriesManwon: [],
      flags: [],
      notes: ['이미지에서 유효한 근저당 채권최고액이 확인되지 않았습니다.'],
    }
    expect(toRegistrySnapshot(empty, undefined, NOW)).toBeNull()
    expect(toRegistrySnapshot(null, undefined, NOW)).toBeNull()
  })

  it('사진 분석이라도 금액이나 신호가 있으면 저장할 수 있다', () => {
    const result: RegistryParseResult = {
      mortgageMaxManwon: 0,
      mortgageEntriesManwon: [],
      flags: [{ code: 'auction', label: '경매개시결정', severity: 'critical', summary: '' }],
      notes: [],
    }
    expect(toRegistrySnapshot(result, undefined, NOW)?.flagCodes).toEqual(['auction'])
  })
})

describe('저장 형식', () => {
  it('채권최고액 합계와 신호 코드만 저장한다', () => {
    const text = [
      '소유자 홍길동 서울특별시 ○○구 ○○로 1',
      '【을구】 1 근저당권설정 채권최고액 금 120,000,000원',
      '2 근저당권설정 채권최고액 금 30,000,000원',
      '【갑구】 3 가압류',
    ].join('\n')
    const saved = encodeRegistrySnapshot(fromText(text)!)
    expect(JSON.parse(saved)).toEqual({
      version: 1,
      checkedAt: NOW.toISOString(),
      mortgageMaxManwon: 15000,
      flagCodes: ['provisional_seizure'],
    })
    expect(saved).not.toContain('홍길동')
    expect(saved).not.toContain('서울')
    // 채권 항목별 금액(12000, 3000)은 남기지 않는다
    expect(saved).not.toContain('12000')
    expect(saved).not.toContain('mortgageEntries')
  })

  it.each([
    ['JSON이 아님', '{broken'],
    ['배열', '[]'],
    ['다른 버전', JSON.stringify({ ...snap(1), version: 2 })],
    ['날짜 아님', JSON.stringify({ ...snap(1), checkedAt: 'yesterday' })],
    ['음수 금액', JSON.stringify({ ...snap(1), mortgageMaxManwon: -1 })],
    ['소수 금액', JSON.stringify({ ...snap(1), mortgageMaxManwon: 1.5 })],
    ['문자 금액', JSON.stringify({ ...snap(1), mortgageMaxManwon: '1000' })],
    ['모르는 신호', JSON.stringify({ ...snap(1), flagCodes: ['unknown'] })],
    ['신호가 배열 아님', JSON.stringify({ ...snap(1), flagCodes: 'trust' })],
  ])('손상된 저장값(%s)은 null', (_name, raw) => {
    expect(decodeRegistrySnapshot(raw)).toBeNull()
  })

  it('저장값을 읽을 때 모르는 항목은 버린다', () => {
    const raw = JSON.stringify({ ...snap(100, ['trust']), address: '서울' })
    expect(decodeRegistrySnapshot(raw)).toEqual(snap(100, ['trust']))
  })

  it('저장소에서 읽고 쓰며 손상 여부를 알려준다', () => {
    const store = new Map<string, string>()
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    }
    expect(loadRegistryBaseline(storage)).toEqual({ snapshot: null, corrupted: false })

    saveRegistryBaseline(storage, snap(5000, ['seizure']))
    expect(loadRegistryBaseline(storage)).toEqual({
      snapshot: snap(5000, ['seizure']),
      corrupted: false,
    })

    store.set(REGISTRY_BASELINE_KEY, '{broken')
    expect(loadRegistryBaseline(storage)).toEqual({ snapshot: null, corrupted: true })

    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
    }
    expect(loadRegistryBaseline(blocked)).toEqual({ snapshot: null, corrupted: false })
  })
})
