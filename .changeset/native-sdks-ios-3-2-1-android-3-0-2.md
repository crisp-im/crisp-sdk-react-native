---
"crisp-sdk-react-native": patch
---

Update to Crisp iOS SDK 3.2.1 and to Crisp Android SDK 3.0.2.

- Visitors no longer lose their session, and their conversation, after a few hours without opening the chat. On Android, only apps that deny Cookies were affected.
- Dismissing and reopening the keyboard no longer hides the latest messages.
- Android: the `user.userId` of the messages in `onMessageSent` and `onMessageReceived` is now set. Crisp Android 3.0.0 always left it empty.
- Android: the chat's web view is hardened, as on iOS since Crisp iOS 3.2.0. Links in the chat open for `http`, `https`, `mailto` and `tel` only, so a deep link with your app's custom scheme is ignored: use an `https` App Link instead. Files download over `https` only.
- Android: the chatbox now runs on its own domain instead of `appassets.androidplatform.net`, so other web views of the app no longer share its session. Existing sessions move to the new domain once per install, which delays the first chatbox load after the update by up to 2 seconds.
