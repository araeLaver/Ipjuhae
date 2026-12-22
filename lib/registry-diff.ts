/**
 * 등기부 재확인: 사용자가 직접 두 번 분석한 결과를 비교한다.
 *
 * 등기부를 자동으로 조회하거나 감시하지 않는다. 계약 전 분석 결과를 이 브라우저에
 * "기준"으로 저장해 두고, 잔금일에 새로 분석한 결과와 비교할 뿐이다.
 *
 * 저장하는 값은 채권최고액 합계와 위험 신호 코드뿐이다. 이름, 주소, 등기부 원문,
 * 이미지, 채권 항목별 금액은 저장하지 않는다.
 */
import type { RegistryFlagCode, RegistryParseResult } from '@/lib/registry-parser'

/** 이 브라우저에 저장하는 계약 전 기준의 키 */
export const REGISTRY_BASELINE_KEY = 'ipjuhae.registry-baseline.v1'

export interface RegistrySnapshot {
  version: 1
  /** ISO 8601 */
  checkedAt: string
  mortgageMaxManwon: number
  flagCodes: RegistryFlagCode[]
}

/**
 * 위험 신호 코드별 짧은 이름. Record라서 registry-parser에 코드가 늘면 타입 검사에서 걸린다.
 * 순서는 화면에 보이는 순서다.
 */
export const REGISTRY_FLAG_LABELS: Record<RegistryFlagCode, string> = {
  auction: '경매개시결정',
  trust: '신탁 등기',
  seizure: '압류',
  provisional_seizure: '가압류',
  lease_registration: '임차권등기명령',
  provisional_registration: '가등기 / 예고등기',
}

const FLAG_ORDER = Object.keys(REGISTRY_FLAG_LABELS) as RegistryFlagCode[]

function isFlagCode(value: unknown): value is RegistryFlagCode {
  return typeof value === 'string' && (FLAG_ORDER as string[]).includes(value)
}

function sortFlags(codes: Iterable<RegistryFlagCode>): RegistryFlagCode[] {
  const set = new Set(codes)
  return FLAG_ORDER.filter((code) => set.has(code))
}

function isValidManwon(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

/** 등기부 갑구·을구 텍스트로 보이는지 판단하는 단서 */
const REGISTRY_TEXT_HINT = /갑구|을구|채권최고액|근저당|소유권/

/**
 * 이 분석 결과로 비교할 수 있는지 판단한다.
 *
 * - 채권최고액이나 위험 신호가 하나라도 읽혔으면 비교할 수 있다.
 * - 둘 다 비어 있으면 "깨끗한 등기부"인지 "읽지 못한 것"인지 결과만으로는 구분할 수 없다.
 *   붙여넣은 텍스트에 등기부 단서(갑구, 을구, 근저당 등)가 있을 때만 비교할 수 있다고 본다.
 *   그래서 근저당이 모두 말소된 등기부(근저당권말소 줄이 있음)는 0원으로 비교된다.
 * - 사진 분석은 원문을 볼 수 없으므로 빈 결과면 비교할 수 없다.
 */
export function isComparableResult(
  result: RegistryParseResult | null | undefined,
  sourceText?: string,
): boolean {
  if (!result || !isValidManwon(result.mortgageMaxManwon)) return false
  if (result.mortgageMaxManwon > 0) return true
  if (Array.isArray(result.flags) && result.flags.some((f) => isFlagCode(f?.code))) return true
  return typeof sourceText === 'string' && REGISTRY_TEXT_HINT.test(sourceText)
}

/** 분석 결과를 저장 형식으로 바꾼다. 비교할 수 없는 결과면 null. */
export function toRegistrySnapshot(
  result: RegistryParseResult | null | undefined,
  sourceText?: string,
  now: Date = new Date(),
): RegistrySnapshot | null {
  if (!result || !isComparableResult(result, sourceText)) return null
  return {
    version: 1,
    checkedAt: now.toISOString(),
    mortgageMaxManwon: result.mortgageMaxManwon,
    flagCodes: sortFlags(result.flags.map((f) => f.code).filter(isFlagCode)),
  }
}

/** 저장 문자열을 읽는다. 손상되었거나 버전이 다르면 null. 알려진 네 항목만 돌려준다. */
export function decodeRegistrySnapshot(raw: string | null | undefined): RegistrySnapshot | null {
  if (typeof raw !== 'string' || !raw) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const obj = value as Record<string, unknown>
  if (obj.version !== 1) return null
  if (typeof obj.checkedAt !== 'string' || Number.isNaN(Date.parse(obj.checkedAt))) return null
  if (!isValidManwon(obj.mortgageMaxManwon)) return null
  if (!Array.isArray(obj.flagCodes) || !obj.flagCodes.every(isFlagCode)) return null
  return {
    version: 1,
    checkedAt: obj.checkedAt,
    mortgageMaxManwon: obj.mortgageMaxManwon,
    flagCodes: sortFlags(obj.flagCodes),
  }
}

export function encodeRegistrySnapshot(snapshot: RegistrySnapshot): string {
  const { version, checkedAt, mortgageMaxManwon, flagCodes } = snapshot
  return JSON.stringify({ version, checkedAt, mortgageMaxManwon, flagCodes: sortFlags(flagCodes) })
}

export interface StoredBaseline {
  snapshot: RegistrySnapshot | null
  /** 저장값은 있는데 읽을 수 없는 경우 */
  corrupted: boolean
}

/** 저장된 기준을 읽는다. 저장소 접근이 막혀 있으면 없는 것으로 본다. */
export function loadRegistryBaseline(storage: Pick<Storage, 'getItem'>): StoredBaseline {
  let raw: string | null = null
  try {
    raw = storage.getItem(REGISTRY_BASELINE_KEY)
  } catch {
    return { snapshot: null, corrupted: false }
  }
  const snapshot = decodeRegistrySnapshot(raw)
  return { snapshot, corrupted: raw !== null && snapshot === null }
}

export function saveRegistryBaseline(
  storage: Pick<Storage, 'setItem'>,
  snapshot: RegistrySnapshot,
): void {
  storage.setItem(REGISTRY_BASELINE_KEY, encodeRegistrySnapshot(snapshot))
}

export type MortgageChange = 'increased' | 'decreased' | 'cleared' | 'same'

export type RegistryDiff =
  | { comparable: false }
  | {
      comparable: true
      mortgageBeforeManwon: number
      mortgageAfterManwon: number
      /** after - before */
      mortgageDeltaManwon: number
      mortgageChange: MortgageChange
      addedFlags: RegistryFlagCode[]
      removedFlags: RegistryFlagCode[]
      hasChanges: boolean
    }

/** 두 스냅샷을 비교한다. 어느 한쪽이라도 없거나 손상됐으면 비교할 수 없다. */
export function diffRegistry(
  before: RegistrySnapshot | null | undefined,
  after: RegistrySnapshot | null | undefined,
): RegistryDiff {
  const a = before ? decodeRegistrySnapshot(encodeSafe(before)) : null
  const b = after ? decodeRegistrySnapshot(encodeSafe(after)) : null
  if (!a || !b) return { comparable: false }

  const delta = b.mortgageMaxManwon - a.mortgageMaxManwon
  const mortgageChange: MortgageChange =
    delta === 0
      ? 'same'
      : delta > 0
        ? 'increased'
        : b.mortgageMaxManwon === 0
          ? 'cleared'
          : 'decreased'

  const beforeSet = new Set(a.flagCodes)
  const afterSet = new Set(b.flagCodes)
  const addedFlags = b.flagCodes.filter((code) => !beforeSet.has(code))
  const removedFlags = a.flagCodes.filter((code) => !afterSet.has(code))

  return {
    comparable: true,
    mortgageBeforeManwon: a.mortgageMaxManwon,
    mortgageAfterManwon: b.mortgageMaxManwon,
    mortgageDeltaManwon: delta,
    mortgageChange,
    addedFlags,
    removedFlags,
    hasChanges: delta !== 0 || addedFlags.length > 0 || removedFlags.length > 0,
  }
}

function encodeSafe(snapshot: RegistrySnapshot): string | null {
  try {
    return JSON.stringify(snapshot)
  } catch {
    return null
  }
}
