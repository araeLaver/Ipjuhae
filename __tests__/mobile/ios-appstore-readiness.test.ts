import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const appJson = JSON.parse(
  readFileSync(join(process.cwd(), 'mobile', 'app.json'), 'utf-8'),
)

describe('iOS App Store readiness (mobile/app.json)', () => {
  it('sets bundleIdentifier, disables iPad target for v1, and declares export compliance', () => {
    expect(appJson.expo.ios.bundleIdentifier).toBe('com.ipjuhae.app')
    expect(appJson.expo.ios.supportsTablet).toBe(false)
    expect(appJson.expo.ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false)
  })

  it('declares Apple required-reason Privacy Manifest (ITMS-91053 guard)', () => {
    const manifest = appJson.expo.ios.privacyManifests
    expect(manifest).toBeDefined()
    expect(manifest.NSPrivacyTracking).toBe(false)

    const apiTypes = new Map(
      manifest.NSPrivacyAccessedAPITypes.map((entry: { NSPrivacyAccessedAPIType: string; NSPrivacyAccessedAPITypeReasons: string[] }) => [
        entry.NSPrivacyAccessedAPIType,
        entry.NSPrivacyAccessedAPITypeReasons,
      ]),
    )
    expect(apiTypes.get('NSPrivacyAccessedAPICategoryUserDefaults')).toContain('CA92.1')
    expect(apiTypes.get('NSPrivacyAccessedAPICategoryFileTimestamp')).toContain('C617.1')
  })

  it('includes descriptive Korean camera and photo library usage strings and disables unused microphone permission', () => {
    expect(appJson.expo.ios.infoPlist.NSCameraUsageDescription.length).toBeGreaterThanOrEqual(20)
    expect(appJson.expo.ios.infoPlist.NSPhotoLibraryUsageDescription.length).toBeGreaterThanOrEqual(20)
    expect(appJson.expo.ios.infoPlist.NSMicrophoneUsageDescription).toBeUndefined()

    const cameraPlugin = appJson.expo.plugins.find(
      (p: unknown) => Array.isArray(p) && p[0] === 'expo-camera',
    )
    const pickerPlugin = appJson.expo.plugins.find(
      (p: unknown) => Array.isArray(p) && p[0] === 'expo-image-picker',
    )
    expect(cameraPlugin?.[1]?.microphonePermission).toBe(false)
    expect(pickerPlugin?.[1]?.microphonePermission).toBe(false)
  })

  it('registers UIScene lifecycle config plugin for iOS 27 / Xcode 27 compatibility', () => {
    expect(appJson.expo.plugins).toContain('./plugins/with-ios-scene-delegate')
    const pluginSource = readFileSync(
      join(process.cwd(), 'mobile', 'plugins', 'with-ios-scene-delegate.js'),
      'utf-8',
    )
    expect(pluginSource).toContain('UIApplicationSceneManifest')
    expect(pluginSource).toContain('UIWindowSceneDelegate')
    expect(pluginSource).toContain('configurationForConnecting')
  })

  it('uses explicit JS HeaderBackButton on stack screens to avoid iOS/iPadOS 27 unresponsive native back buttons (Guideline 2.1a)', () => {
    const navSource = readFileSync(
      join(process.cwd(), 'mobile', 'src', 'navigation', 'AppNavigator.tsx'),
      'utf-8',
    )
    expect(navSource).toContain('HeaderBackButton')
    expect(navSource).toContain('headerBackVisible: false')
    expect(navSource).toContain('headerLeft:')
  })

  it('provides UGC EULA zero-tolerance policy, objectionable filter, 24h SLA, and in-app contact info (Guideline 1.2)', () => {
    const safetySource = readFileSync(
      join(process.cwd(), 'mobile', 'src', 'lib', 'communitySafety.ts'),
      'utf-8',
    )
    expect(safetySource).toContain('Zero Tolerance')
    expect(safetySource).toContain('24시간')
    expect(safetySource).toContain('ipjuhae.official@gmail.com')
    expect(safetySource).toContain('checkObjectionableContent')
  })
})
