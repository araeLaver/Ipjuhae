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

  it('includes descriptive Korean camera and photo library usage strings', () => {
    expect(appJson.expo.ios.infoPlist.NSCameraUsageDescription.length).toBeGreaterThanOrEqual(20)
    expect(appJson.expo.ios.infoPlist.NSPhotoLibraryUsageDescription.length).toBeGreaterThanOrEqual(20)
  })
})
