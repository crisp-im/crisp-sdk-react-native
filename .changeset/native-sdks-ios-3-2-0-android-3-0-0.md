---
"crisp-sdk-react-native": patch
---

Update to Crisp iOS SDK 3.2.0 and to Crisp Android SDK 3.0.0, the first stable release of the Android web chatbox SDK.

- iOS: the `timestamp` of the messages in `onMessageSent` and `onMessageReceived` is now the right date. Crisp iOS 3.1.2 decoded the chatbox's milliseconds as seconds since 2001, so 1.0.0-next.0 reported dates around the year 59000.
- iOS: links in the chat now open for `http`, `https`, `mailto` and `tel` only. Other schemes, such as a deep link to your app, are ignored.
- iOS: Safari's Web Inspector no longer attaches to the chat's web view.
- iOS: the chat's web view is hardened (Content Security Policy, bridge messages accepted from the chat page only, file downloads over https only).
- Android: Crisp Android 3.0.0 has no change from 3.0.0beta3 apart from its version.
