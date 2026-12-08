---
"crisp-sdk-react-native": major
---

Migrate to Crisp iOS SDK 3.1.2 and Crisp Android SDK 3.0.0beta3, the web chatbox SDKs. On Android, the chatbox opens in a bottom sheet, and notification taps open their conversation above the app. See the [migration guide](./MIGRATION.md#upgrading-to-10-crisp-web-chatbox-sdks).

Expo SDK 54 or newer (React Native 0.81 or newer) is still supported: Crisp Android 3.0.0beta3 requires `compileSdk` 36, Android Gradle Plugin 8.11 or newer and Kotlin 2.1.20 or newer. On iOS, the Crisp SDK comes from Swift Package Manager, as CocoaPods trunk is read-only: the config plugin, now required, adds `crisp_spm_post_install(installer)` to the Podfile, and bare React Native projects add it by hand. Crisp iOS 3.1.2 keeps the visitor's conversation when the app updates from 0.4.x (Crisp iOS 2.x).

Breaking changes:

- License: the package is now distributed under the Crisp license of the native SDKs (use as is, modifications are not allowed) instead of MIT. Versions up to 0.4.4 stay under MIT.
- iOS: the app must declare `NSCameraUsageDescription` and `NSMicrophoneUsageDescription`, otherwise Crisp iOS 3.x displays a configuration screen instead of the chat.
- Android: `openChat()` throws `ERR_CRISP_UNSUPPORTED`, as the native SDK cannot open the chat section directly yet. Call `show()` instead.
- Android: `getSessionIdentifier()` resolves to `null` unless the chatbox is shown.
- Android: the `content` of non-text messages in `onMessageSent` and `onMessageReceived` is an empty string, as on iOS.
- Android: `setUserCompany()` ignores an `employment` without `role`, with a warning.
- Android: the config plugin requires Firebase Messaging 25.1.2 or newer (Firebase BoM 34.18.0, added when the app sets no version) and removes the Crisp Android 2.x dependencies added by previous versions.
