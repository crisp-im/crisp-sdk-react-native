import {
  type ConfigPlugin,
  WarningAggregator,
  withEntitlementsPlist,
  withInfoPlist,
  withPodfile,
} from "expo/config-plugins";

import type { NotificationMode } from "./withExpoCrisp";

type IosNotificationConfig = {
  websiteId: string;
  mode: NotificationMode;
};

export const withIosNotifications: ConfigPlugin<[string, NotificationMode]> = (
  config,
  [websiteId, mode],
) => {
  const notificationConfig: IosNotificationConfig = { websiteId, mode };

  if (mode === "coexistence") {
    return withIosCoexistence(config, notificationConfig);
  }

  return withIosSdkManaged(config, notificationConfig);
};

// =============================================================================
// SDK-Managed Mode (existing behavior, extracted)
// =============================================================================

const withIosSdkManaged: ConfigPlugin<IosNotificationConfig> = (config, { websiteId }) => {
  // Add remote-notification to UIBackgroundModes
  config = withInfoPlist(config, (config) => {
    const modes = config.modResults.UIBackgroundModes ?? [];
    if (!modes.includes("remote-notification")) {
      config.modResults.UIBackgroundModes = [...modes, "remote-notification"];
    }

    // Store websiteId for CrispAppDelegateSubscriber to read at runtime
    config.modResults.CrispWebsiteId = websiteId;
    config.modResults.CrispNotificationsEnabled = true;
    config.modResults.CrispNotificationsMode = "sdk-managed";

    return config;
  });

  // Add aps-environment entitlement
  config = withEntitlementsPlist(config, (config) => {
    config.modResults["aps-environment"] ??= "production";
    return config;
  });

  return config;
};

// =============================================================================
// Coexistence Mode
// =============================================================================

const withIosCoexistence: ConfigPlugin<IosNotificationConfig> = (config, { websiteId }) => {
  // Add remote-notification to UIBackgroundModes + plist config
  config = withInfoPlist(config, (config) => {
    const modes = config.modResults.UIBackgroundModes ?? [];
    if (!modes.includes("remote-notification")) {
      config.modResults.UIBackgroundModes = [...modes, "remote-notification"];
    }

    // Store websiteId for CrispAppDelegateSubscriber to read at runtime
    config.modResults.CrispWebsiteId = websiteId;

    // In coexistence mode, CrispNotificationsEnabled is true too (the delegate registers for
    // remote notifications in both modes); CrispNotificationsMode tells the delegate to pass
    // the notifications that are not from Crisp to the delegates it replaced
    config.modResults.CrispNotificationsEnabled = true;
    config.modResults.CrispNotificationsMode = "coexistence";

    return config;
  });

  // Add aps-environment entitlement
  config = withEntitlementsPlist(config, (config) => {
    config.modResults["aps-environment"] ??= "production";
    return config;
  });

  return config;
};

// =============================================================================
// Crisp iOS SDK from Swift Package Manager
// =============================================================================

const SWIFT_PACKAGE_TAG = "crisp-sdk-react-native-swift-package";

// Defined in ios/crisp_spm.rb, which the podspec loads; also in MIGRATION.md for bare projects
export const CRISP_POST_INSTALL = "crisp_spm_post_install";

/**
 * The podspec installs the Crisp iOS SDK as a Swift package. React Native 0.88 and earlier do
 * not embed its `CrispClient` framework in the app, which then crashes at launch, so the plugin
 * calls `crisp_spm_post_install` right after `react_native_post_install` in the Podfile. On
 * React Native 0.89 and later, which embed it, the call does nothing.
 */
export const withCrispSwiftPackage: ConfigPlugin = (config) => {
  return withPodfile(config, (config) => {
    const contents = addCrispPostInstall(config.modResults.contents);
    if (contents === null) {
      WarningAggregator.addWarningIOS(
        "crisp-sdk-react-native",
        "Could not locate the react_native_post_install(...) call in the Podfile: add " +
          `${CRISP_POST_INSTALL}(installer) after it by hand, see MIGRATION.md. ` +
          "Without it, pod install stops.",
      );
      return config;
    }
    config.modResults.contents = contents;
    return config;
  });
};

/**
 * Inserts the call after the `react_native_post_install(...)` call, replacing the one an earlier
 * prebuild inserted. Returns null when it cannot locate the call.
 */
export function addCrispPostInstall(podfile: string): string | null {
  const begin = `# @generated begin ${SWIFT_PACKAGE_TAG}`;
  const end = `# @generated end ${SWIFT_PACKAGE_TAG}`;
  const withoutCall = podfile.replace(
    new RegExp(`\\n[ \\t]*${escapeRegExp(begin)}[\\s\\S]*?${escapeRegExp(end)}[^\\n]*`),
    "",
  );

  // Only a call that starts its line: skips commented-out calls
  const match = /^[ \t]*react_native_post_install\(/m.exec(withoutCall);
  if (!match) return null;
  const call = match.index + match[0].indexOf("react_native_post_install");
  const open = call + "react_native_post_install".length;

  let depth = 0;
  let close = -1;
  for (let index = open; index < withoutCall.length; index++) {
    if (withoutCall[index] === "(") depth++;
    if (withoutCall[index] === ")" && --depth === 0) {
      close = index;
      break;
    }
  }
  if (close === -1) return null;

  // The post_install block parameter, passed first to react_native_post_install
  const firstArgument = withoutCall.slice(open + 1, close).split(",")[0].trim();
  const installer = /^[a-z_]\w*$/.test(firstArgument) ? firstArgument : "installer";

  const lineStart = withoutCall.lastIndexOf("\n", call) + 1;
  const indent = /^[ \t]*/.exec(withoutCall.slice(lineStart, call))?.[0] ?? "";
  const lineEnd = withoutCall.indexOf("\n", close);
  const insertAt = lineEnd === -1 ? withoutCall.length : lineEnd;
  const block = [
    `${begin} - expo prebuild (DO NOT MODIFY)`,
    `${CRISP_POST_INSTALL}(${installer})`,
    end,
  ]
    .map((line) => indent + line)
    .join("\n");

  return `${withoutCall.slice(0, insertAt)}\n${block}${withoutCall.slice(insertAt)}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
