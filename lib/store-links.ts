export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.ipjuhae.app'

export const APP_STORE_URL = 'https://apps.apple.com/kr/app/id6846058361'

export function isPlayStoreLive(
  envValue: string | undefined = process.env.NEXT_PUBLIC_PLAY_STORE_LIVE,
): boolean {
  return envValue !== 'false'
}

export function isAppStoreLive(
  envValue: string | undefined = process.env.NEXT_PUBLIC_APP_STORE_LIVE,
): boolean {
  return envValue === 'true'
}
