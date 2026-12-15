# crisp-sdk-react-native

## 1.0.1

### Patch Changes

- 3b5ae46: Update to Crisp iOS SDK 3.2.1 and to Crisp Android SDK 3.0.2.

  - Visitors no longer lose their session, and their conversation, after a few hours without opening the chat. On Android, only apps that deny Cookies were affected.
  - Dismissing and reopening the keyboard no longer hides the latest messages.
  - Android: the `user.userId` of the messages in `onMessageSent` and `onMessageReceived` is now set. Crisp Android 3.0.0 always left it empty.
  - Android: the chat's web view is hardened, as on iOS since Crisp iOS 3.2.0. Links in the chat open for `http`, `https`, `mailto` and `tel` only, so a deep link with your app's custom scheme is ignored: use an `https` App Link instead. Files download over `https` only.
  - Android: the chatbox now runs on its own domain instead of `appassets.androidplatform.net`, so other web views of the app no longer share its session. Existing sessions move to the new domain once per install, which delays the first chatbox load after the update by up to 2 seconds.

## 1.0.0

### Major Changes

- 75a9b14: Migrate to Crisp iOS SDK 3.2.0 and Crisp Android SDK 3.0.0, the web chatbox SDKs. On Android, the chatbox opens in a bottom sheet, and notification taps open their conversation above the app. See the [migration guide](./MIGRATION.md#upgrading-to-10-crisp-web-chatbox-sdks).

  Expo SDK 54 or newer (React Native 0.81 or newer) is still supported: Crisp Android 3.0.0 requires `compileSdk` 36, Android Gradle Plugin 8.11 or newer and Kotlin 2.1.20 or newer. On iOS, the Crisp SDK comes from Swift Package Manager, as CocoaPods trunk is read-only: the config plugin, now required, adds `crisp_spm_post_install(installer)` to the Podfile, and bare React Native projects add it by hand. Crisp iOS 3.2.0 keeps the visitor's conversation when the app updates from 0.4.x (Crisp iOS 2.x).

### Breaking changes:

- License: the package is now distributed under the Crisp license of the native SDKs (use as is, modifications are not allowed) instead of MIT. Versions up to 0.4.4 stay under MIT.
- iOS: the app must declare `NSCameraUsageDescription` and `NSMicrophoneUsageDescription`, otherwise Crisp iOS 3.x displays a configuration screen instead of the chat.
- Android: `openChat()` throws `ERR_CRISP_UNSUPPORTED`, as the native SDK cannot open the chat section directly yet. Call `show()` instead.
- Android: `getSessionIdentifier()` resolves to `null` unless the chatbox is shown.
- Android: the `content` of non-text messages in `onMessageSent` and `onMessageReceived` is an empty string, as on iOS.
- Android: `setUserCompany()` ignores an `employment` without `role`, with a warning.
- Android: the config plugin requires Firebase Messaging 25.1.2 or newer (Firebase BoM 34.18.0, added when the app sets no version) and removes the Crisp Android 2.x dependencies added by previous versions.

### Patch Changes

- 0a5aea4: Include the migration and push notification guides in the npm package. Restrict packaged native files to source files and the Swift tests referenced by the podspec, excluding local native build artifacts.
- f5dbf6e: iOS coexistence mode: a notification center delegate installed after Crisp that forwards back to Crisp, such as React Native Firebase Messaging, no longer makes the two delegates call each other until the app crashes. The notifications that are not from Crisp now reach each replaced delegate once, most recent first.
- 970ce1f: iOS: tapping a Crisp notification while the app is not running now opens the chatbox once the app launches. The notification center delegate was set after launch finished, so iOS dropped the tap.
- 2070703: Update to Crisp iOS SDK 3.2.0 and to Crisp Android SDK 3.0.0, the first stable release of the Android web chatbox SDK.

  - iOS: the `timestamp` of the messages in `onMessageSent` and `onMessageReceived` is now the right date. Crisp iOS 3.1.2 decoded the chatbox's milliseconds as seconds since 2001, so 1.0.0-next.0 reported dates around the year 59000.
  - iOS: links in the chat now open for `http`, `https`, `mailto` and `tel` only. Other schemes, such as a deep link to your app, are ignored.
  - iOS: Safari's Web Inspector no longer attaches to the chat's web view.
  - iOS: the chat's web view is hardened (Content Security Policy, bridge messages accepted from the chat page only, file downloads over https only).
  - Android: Crisp Android 3.0.0 has no change from 3.0.0beta3 apart from its version.

## 0.4.4

### Patch Changes

- dea192e: Fix `show()` on iOS doing nothing when another modal is already on screen. The chatbox was presented on the key window's root view controller, which UIKit refuses while it is already presenting another controller ("Attempt to present … which is already presenting …"). It is now presented on the top-most view controller, like the notification-tap presentation, and `show()` is a no-op when a chatbox is already presented or a transition is in flight.
- 6dcb22f: Present the Crisp chatbox from a single native code path. `show()`, `openChat()`, `searchHelpdesk()`, `openHelpdeskArticle()` and the iOS notification tap now share one iOS presenter that applies the destination and presents `ChatViewController` in one main-thread step, instead of two separate bridge calls from JavaScript. On iOS, opening the chatbox while a modal is already being dismissed now waits for the transition to finish instead of being silently dropped. Android behavior is unchanged.
- 3f3df64: Update the Crisp Android SDK to 2.0.25 in the native module and Expo config plugin. This upgrades OkHttp and its logging interceptor to 4.12.1 to mitigate compromised eMudhra certificates and prevents chat crashes caused by resource shrinking in optimized Android builds. No JavaScript API changes are required; rebuild the Android app to include the native fixes.

## 0.3.1

### Minor Changes

- Upgrade to Expo SDK 56 and bump Crisp Android SDK to 2.0.21

### Patch Changes

- 0e182eb: Add migration guide from `react-native-crisp-chat-sdk` to `crisp-sdk-react-native` with step-by-step instructions, before/after code examples, and API change reference
