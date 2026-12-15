# Preparing and publishing a release

## Status of the 1.0 migration

The source pins Crisp iOS **3.2.1**, installed with Swift Package Manager as CocoaPods trunk is read-only, and Android **3.0.2**, the Web chatbox SDKs. Crisp Android 3.0.2 requires `compileSdk` 36, Android Gradle Plugin 8.11 or newer and Kotlin 2.1.20 or newer, so the package requires Expo SDK 54 or newer (React Native 0.81 or newer) through its peer dependencies. The development dependencies and examples use Expo SDK 58.

Evidence gathered so far, to review in the release PR before acknowledging the criteria below:

- Android: real FCM pushes on a physical device, from a release build of the packed module in an Expo 58 app, in both notification modes: foreground, background and process not running, with the tap opening the conversation, and no notification after logout. Interference with non-Crisp pushes in coexistence mode is not validated on a device.
- Expo 54.0.38 / React Native 0.81.5 with a packed module: a release build against the published Crisp Android 3.0.0beta3, and device checks on 3.0.0beta3 snapshots (the last one, whose classes only differ from the published artifact by the version string, on an Android emulator): on Android, a release build on a physical device opens the chatbox, emits the chat, session and message events, switches users, and delivers real FCM pushes in background and with the process not running, with the tap opening the conversation. On iOS, with Crisp iOS 3.1.1 from CocoaPods, the Release build launched, configured Crisp and opened the chatbox on an iOS 18.6 simulator. Expo 54 apps built with the iOS 27 SDK crash at launch on iOS 27, without the UIScene lifecycle that Expo SDK 58 adopts; this is unrelated to the module.
- iOS, Crisp iOS 3.1.1 from CocoaPods: every public export exercised on an iOS 27 simulator, with simulated pushes in both modes, including a tap that launches the app and coexistence with a delegate that forwards back to Crisp as React Native Firebase does. Real APNs delivery is not validated.
- iOS, Crisp iOS 3.2.1 from Swift Package Manager, built with Xcode 27.2: its Swift package only differs from 3.2.0 by its version and its `CrispClient` binary target (Crisp Web client 4.20.1). The `bare-example` Release build (React Native 0.88) resolves 3.2.1, embeds `CrispClient.framework`, opens the chatbox on an iOS 27 simulator and emits the chat, session and message events, with the message's `timestamp` within 80 ms of the event.
- Android, Crisp Android 3.0.2: its POM and AAR metadata are the same as 3.0.0's (`minCompileSdk` 36), and its public API only adds the `CrispClient.DOMAIN` constant. A `bare-example` Release build against the published 3.0.2 opens the chatbox on an Android emulator (Pixel 8, Android 37.1), sends a message, and emits the chat, session and message events, with the message's `user.userId` set.
- Crisp iOS 3.2.1 and Android 3.0.2 in Expo apps, Release builds:
  - `example` (Expo 58): `expo prebuild --clean` adds `crisp_spm_post_install(installer)` once, and the iOS build resolves Crisp iOS 3.2.1 and embeds `CrispClient.framework`. On an iOS 18.6 simulator and an Android emulator (Pixel 8, Android 37.1), the chatbox opens, the session loads, and a sent message emits the message events. On iOS, `timestamp` is within 90 ms of the event. On Android, `user.userId` is set.
  - Expo 54.0.36 / React Native 0.81.5 app with the packed module and a placeholder Website ID: the iOS and Android builds succeed, and the chatbox opens on an iOS 18.6 simulator and an Android emulator. Without the camera and microphone usage descriptions, Crisp iOS shows its configuration screen instead of the chat. Sessions and messages are not checked on Expo 54.
- iOS, Crisp iOS 3.2.0 from Swift Package Manager, built with Xcode 27.2: the `bare-example` Release build (React Native 0.88) embeds `CrispClient.framework` and opens the chatbox on an iOS 27 simulator. `onMessageSent` gives the message's `timestamp` within 130 ms of the event, where the same build with Crisp iOS 3.1.2 gave a date in the year 58939.
- Android, Crisp Android 3.0.0: its classes only differ from 3.0.0beta3 by the version string and the line numbers of Compose source information, and its POM and AAR metadata are the same, so the 3.0.0beta3 evidence above applies. A `bare-example` Release build against the published 3.0.0 opens the chatbox on an Android emulator (Pixel 8, Android 37.1), sends a message, and emits the chat, session and message events, with the message's `timestamp` within 250 ms of the event.
- iOS, Crisp iOS 3.1.2 from Swift Package Manager, built with Xcode 27.2 from the packed module (`bare-example` uses the repository source):
  - Release builds open the chatbox in an Expo 58 app and in `bare-example` (React Native 0.88) on an iOS 27 simulator, and in an Expo 54 app with `useFrameworks: dynamic` on an iOS 18.6 simulator.
  - Release archives of Expo 58 and of Expo 54, with the default linkage and with `useFrameworks` static and dynamic, embed `CrispClient.framework`, with no duplicate xcframework signature. Signed for development, the Expo 58 archive launches and opens the chatbox on an iPhone 11 Pro with iOS 27.2.1. Signed for distribution, it passed App Store Connect processing, and the build installed from TestFlight opens the chatbox on the same iPhone.
  - `expo prebuild`, with or without `--clean`, adds `crisp_spm_post_install(installer)` to the Podfile once, and `pod install` stops when the call is missing.
  - In-place upgrade from 0.4.4 (Crisp iOS 2.13.0) on an iOS 27 simulator: an anonymous visitor keeps their session identifier and conversation. Identified users, logout and interrupted upgrades are not checked on iOS.
  - The `Migration` test spec passes (17 tests). Running it in an app needs a deployment target of 15.0 or later for its test target (Xcode 27 rejects the podspec's 14.0) and its module map path rewritten as React Native 0.88 does for app targets (`${PODS_CONFIGURATION_BUILD_DIR}/ExpoCrispSdk.modulemap`).

`androidOfficialSdk` is required for a stable release only: a prerelease on `next` exists precisely while Crisp Android 3.x is in beta. Every other criterion applies to prereleases too.

## Prerelease channel

While Crisp Android 3.x is in beta, `master` keeps the stable `0.4.x` line and the `next` branch is in Changesets prerelease mode (`.changeset/pre.json`): on `next`, `yarn version` produces `1.0.0-next.N`. Prereleases follow the steps below with `next` in place of `master`. The `Build and Release` workflow publishes a prerelease to the npm dist-tag named by its identifier (`next`), and a stable version to `latest`, as npm 11 refuses to publish a prerelease without an explicit tag. The publication criteria apply to prereleases too, except `androidOfficialSdk`.

When the stable Android SDK is released and validated, leave prerelease mode on `next` with `yarn changeset pre exit`, merge `next` into `master`, then release `1.0.0` from `master`. A `0.4.x` fix released from `master` in the meantime must also be merged into `next`.

## Prepare a candidate without publishing

Use the latest Node 24 (Node 22 ships npm 10), Yarn 4.7.0 through Corepack, **npm 11.19.1 or newer**, and `tar`. The packaging command refuses older npm before starting validation or creating an artifact directory. This is a maintainer-tool requirement, not a new consumer runtime requirement.

```bash
yarn install --immutable
npm --version
yarn release:prepare
```

The command runs source and plugin lint, release-tool tests, the existing Jest suite, and both TypeScript builds. It then creates an archive in a new temporary directory outside the repository. To retain it at a known location, pass an **absolute, not-yet-existing directory** whose parent exists:

```bash
yarn release:prepare --out-dir /tmp/crisp-release-candidate
```

It inspects the real archive with npm, checks required files and the source inventory, rejects unexpected files and stale builds, verifies its SHA-512 integrity, and loads the config plugin from the extracted package using the workspace's installed Expo dependency. The output directory contains the `.tgz`, extracted contents and `candidate.json`.

This is a packaging smoke test, **not** a native build, device test, push test or fresh dependency-resolution test. It does not modify the package version, changelog, release criteria or Git tags, and does not publish. It keeps the current source version, so do not confuse this local archive with the same numbered version already available on npm.

npm creates and inspects the archive with `--ignore-scripts`; Yarn remains the dependency manager and runs the validations. npm 10.9.3 and 10.9.8 still execute the repository's `prepare` hook during directory packing despite that flag. The packaging tool requires the qualified newer npm rather than patching that hook or silently rewriting project configuration. Yarn's packing behavior differs from npm for nested paths and README files, so it is not used as a substitute.

The public migration, push and API guides are included in the package; this maintainer guide is not. The Swift tests referenced by the podspec's `Migration` test spec remain included. Release scripts, internal readiness state and development artifacts are not distributed.

publint and Are the Types Wrong report that `build/*.js` uses ESM syntax while `package.json` has no `type` field. This is the standard output of `expo-module-scripts`, unchanged since 0.4.x: Metro and TypeScript resolve the package through `main` and `types`. Adding `type` or `exports` would change how bundlers and the config plugin (`app.plugin.js`) resolve the package, so it is out of scope for this migration.

## Publication criteria

`.release-readiness.json` is a **manual, reviewed release gate**, not automatically inferred evidence. Every known criterion must be the boolean `true`; missing fields and string values are rejected. Keep all unproven criteria `false` and record supporting test results and maintainer approval in the release PR before changing them. Reset affected criteria, including publication approval, whenever a candidate changes; do not carry acknowledgments over to an unvalidated candidate.

| Criterion | Evidence required before acknowledging it |
| --- | --- |
| `androidOfficialSdk` | Stable releases only. Official, complete, pinned Android release containing notifications; module and plugin use the same version and the final native APIs. |
| `sessionUpgrade` | Real in-place 2.x → 3.x upgrades preserving anonymous and identified conversations; logout, interrupted migration and account isolation checked. |
| `androidNotifications` | Authorized test Firebase setup; real FCM reception and tap/navigation in foreground, background and process-not-running states; SDK-managed/coexistence modes, no duplicate handling or interference with non-Crisp pushes. Do not equate Android force-stop with normal process death. |
| `reactNativeValidation` | Final tarball installed in representative Expo/RN apps on Android and iOS; documented compatibility, chat, lifecycle/uploads, session handling and notification behavior checked; APNs/device limitations recorded. |
| `licenseFile` | Authorized `LICENSE` supplied by the maintainers and included in the archive. The manifest declares `SEE LICENSE IN LICENSE`, the podspec a commercial license, and README links to this file. Do not invent a copyright owner or license text. |
| `independentReview` | Independent review and release outcome check completed; blocking findings resolved. A self-review is not independent review. |
| `publicationApproved` | Explicit maintainer approval to publish this exact candidate after all other checks. |

```bash
yarn release:check
```

This command fails until every required criterion is acknowledged. It does not publish. The same gate protects `yarn release`, the source tree's `prepublishOnly` hook, and the tag-triggered workflow. CI also requires the tag to equal `v` plus the package version. These are repository safeguards, not npm account access controls; do not bypass them with a direct `npm publish` or `--ignore-scripts` outside the guarded workflow.

## Finalize a release

1. Complete the native migration and device matrix. Rebuild and retest a fresh candidate after any source or dependency change.
2. Check the migration guide (`MIGRATION.md`, "Upgrading to 1.0") and the `web-chatbox-sdks` changeset against the final native API changes.
3. The `web-chatbox-sdks` changeset sets a major bump, released as `1.0.0-next.N` while prerelease mode is active. Use `yarn version` only in the explicitly authorized release PR, never during ordinary candidate preparation.
4. Review all criteria with their evidence, including the authorized license file, independent review and publication approval. A passing CI does not set these flags.
5. Merge the approved release PR. From a clean checkout of its commit on `master` (`next` for a prerelease), follow [Version, tag and publish](#version-tag-and-publish). Do not tag the current development version or publish it locally.

## Version, tag and publish

**Do not run these steps before the release gate passes.** First complete and review every criterion in `.release-readiness.json`, including explicit publication approval. `yarn release:check` must succeed.

Releases are prepared with Changesets and published to npm by GitHub Actions. Start from a dedicated release branch based on the latest `master`:

```bash
git switch master
git pull --ff-only origin master
corepack enable
corepack prepare yarn@4.7.0 --activate
yarn install --immutable
yarn changeset status
yarn version
```

The version command consumes the pending changesets, updates `package.json` and `CHANGELOG.md`, and removes the consumed `.changeset/*.md` files. Review these changes, run `yarn release:validate`, and merge them through a release pull request.

After the release pull request is merged, tag the resulting commit on `master`:

```bash
git switch master
git pull --ff-only origin master
VERSION=$(node -p "require('./package.json').version")
git status --short
git tag -a "v${VERSION}" -m "v${VERSION}"
git push origin "v${VERSION}"
```

Only create the tag when the working tree is clean and the version does not already exist on npm. Pushing the tag triggers the `Build and Release` workflow, which checks the release criteria and tag/version match, runs tests and builds, and publishes the inspected tarball with npm provenance. Do not run `npm publish` locally.

Once the workflow succeeds, verify the published version:

```bash
npm view "crisp-sdk-react-native@${VERSION}" version
```

## CI behavior

`Test and Build` runs the same non-publishing preparation on pushes and PRs, then retains the inspected archive and its report for seven days. It works while publication is blocked.

`Build and Release` starts on version tags but checks the criteria and exact tag/version match before preparing anything. Only a successful preparation enables its separate publishing job with npm OIDC permissions. That job rechecks the criteria and archive integrity, then publishes the **same inspected tarball**, not a new pack of the working directory.

The workflow files do not change remote repository settings. Maintainers must verify required checks and npm trusted publishing permissions before the eventual release. Uploading a candidate artifact is not an npm release.
