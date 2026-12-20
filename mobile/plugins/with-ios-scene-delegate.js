/**
 * Expo Config Plugin: Adopt iOS UIScene lifecycle for Xcode 27+ / iOS 27 SDK.
 *
 * Starting with the iOS 27 SDK, UIKit enforces scene-based lifecycle adoption
 * and terminates apps lacking UIApplicationSceneManifest + SceneDelegate on launch
 * (`_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`).
 */
const fs = require('fs');
const path = require('path');
const {
  IOSConfig,
  withAppDelegate,
  withDangerousMod,
  withInfoPlist,
  withXcodeProject,
} = require('expo/config-plugins');

const SCENE_DELEGATE_SWIFT = `import Expo
import React
import UIKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else { return }
    let newWindow = UIWindow(windowScene: windowScene)
    self.window = newWindow

    if let appDelegate = UIApplication.shared.delegate as? AppDelegate {
      appDelegate.window = newWindow
      if let factory = appDelegate.reactNativeFactory {
        var launchOptions = appDelegate.launchOptions ?? [:]
        if let url = connectionOptions.urlContexts.first?.url {
          launchOptions[.url] = url
        }
        factory.startReactNative(
          withModuleName: "main",
          in: newWindow,
          launchOptions: launchOptions
        )
      }
    }
    newWindow.makeKeyAndVisible()
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    guard let url = URLContexts.first?.url else { return }
    _ = RCTLinkingManager.application(UIApplication.shared, open: url, options: [:])
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = RCTLinkingManager.application(
      UIApplication.shared,
      continue: userActivity,
      restorationHandler: { _ in }
    )
  }
}
`;

function withIosSceneDelegate(config) {
  // 1. Declare UIApplicationSceneManifest in Info.plist
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    };
    return cfg;
  });

  // 2. Write SceneDelegate.swift into ios/<projectName>/
  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const projectName = cfg.modRequest.projectName || 'app';
      const targetPath = path.join(
        cfg.modRequest.platformProjectRoot,
        projectName,
        'SceneDelegate.swift'
      );
      fs.writeFileSync(targetPath, SCENE_DELEGATE_SWIFT, 'utf-8');
      return cfg;
    },
  ]);

  // 3. Register SceneDelegate.swift in Xcode project Compile Sources
  config = withXcodeProject(config, (cfg) => {
    const projectName = cfg.modRequest.projectName || 'app';
    const filePath = `${projectName}/SceneDelegate.swift`;
    IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
      filepath: filePath,
      groupName: projectName,
      project: cfg.modResults,
    });
    return cfg;
  });

  // 4. Update AppDelegate.swift to defer UIWindow creation to SceneDelegate
  config = withAppDelegate(config, (cfg) => {
    if (cfg.modResults.language !== 'swift') {
      return cfg;
    }

    let contents = cfg.modResults.contents;

    if (!contents.includes('import UIKit')) {
      contents = `import UIKit\n${contents}`;
    }

    if (!contents.includes('var launchOptions:')) {
      contents = contents.replace(
        'var reactNativeFactory: RCTReactNativeFactory?',
        'var reactNativeFactory: RCTReactNativeFactory?\n  var launchOptions: [UIApplication.LaunchOptionsKey: Any]?'
      );
    }

    const legacyWindowBlock =
      /#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\([\s\S]*?launchOptions: launchOptions\)\n#endif/;
    if (legacyWindowBlock.test(contents)) {
      contents = contents.replace(
        legacyWindowBlock,
        'self.launchOptions = launchOptions'
      );
    }

    if (!contents.includes('configurationForConnecting')) {
      contents = contents.replace(
        '  // Linking API',
        `  public func application(
    _ application: UIApplication,
    configurationForConnecting connectingSceneSession: UISceneSession,
    options: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    let config = UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
    config.delegateClass = SceneDelegate.self
    return config
  }

  // Linking API`
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
}

module.exports = withIosSceneDelegate;
