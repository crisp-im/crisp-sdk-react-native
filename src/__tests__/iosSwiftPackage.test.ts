import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compileModsAsync, WarningAggregator } from "expo/config-plugins";
import withExpoCrisp from "../../plugin/src/withExpoCrisp";
import { addCrispPostInstall, CRISP_POST_INSTALL } from "../../plugin/src/withIos";

// Expo 58 exports WarningAggregator as a non-configurable property: jest.spyOn cannot replace it
jest.mock("expo/config-plugins", () => {
  const actual = jest.requireActual("expo/config-plugins");
  return {
    ...actual,
    WarningAggregator: { ...actual.WarningAggregator, addWarningIOS: jest.fn() },
  };
});

// Shape of the post_install block of the Expo SDK 54 to 58 template Podfiles
const podfile = `platform :ios, podfile_properties['ios.deploymentTarget'] || '15.1'

target 'app' do
  post_install do |installer|
    react_native_post_install(
      installer,
      config[:reactNativePath],
      :mac_catalyst_enabled => false,
      :ccache_enabled => ccache_enabled?(podfile_properties),
    )
  end
end
`;

const begin = "# @generated begin crisp-sdk-react-native-swift-package";
const end = "# @generated end crisp-sdk-react-native-swift-package";

// Runs the default export as `plugins: ["crisp-sdk-react-native"]` does, notifications disabled
async function prebuildPodfile(contents = podfile) {
  const projectRoot = mkdtempSync(join(tmpdir(), "crisp-podfile-"));
  try {
    mkdirSync(join(projectRoot, "ios"));
    writeFileSync(join(projectRoot, "ios", "Podfile"), contents);
    const config = withExpoCrisp(
      {
        name: "Synthetic Crisp configuration",
        slug: "synthetic-crisp-configuration",
        ios: { bundleIdentifier: "chat.crisp.synthetic" },
      },
      {},
    );
    await compileModsAsync(config, { projectRoot, platforms: ["ios"] });
    return readFileSync(join(projectRoot, "ios", "Podfile"), "utf8");
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
}

describe("Crisp Swift package Podfile step", () => {
  it("calls crisp_spm_post_install after react_native_post_install, without notifications", async () => {
    const result = await prebuildPodfile();
    const call = result.indexOf("react_native_post_install(");
    const close = result.indexOf("    )\n", call);
    const step = result.indexOf(`    ${begin}`);
    expect(step).toBe(close + "    )\n".length);
    expect(result).toContain(`    ${begin} - expo prebuild (DO NOT MODIFY)\n    crisp_spm_post_install(installer)\n    ${end}\n  end\nend`);
  });

  it("keeps one copy across repeated prebuilds", async () => {
    const once = await prebuildPodfile();
    expect(await prebuildPodfile(once)).toBe(once);
  });

  it("inserts after a single-line call, before the code that follows it", () => {
    const custom =
      "post_install do |installer|\n  react_native_post_install(installer, config[:reactNativePath])\n  puts 'after'\nend\n";
    const result = addCrispPostInstall(custom) as string;
    expect(result.indexOf(`  ${begin}`)).toBe(custom.indexOf("  puts"));
    expect(result.indexOf(`  ${end}\n  puts 'after'`)).toBeGreaterThan(0);
  });

  it("passes the installer under the name the post_install block gives it", () => {
    const custom = "post_install do |i|\n  react_native_post_install(\n    i,\n    path,\n  )\nend\n";
    expect(addCrispPostInstall(custom)).toContain("  crisp_spm_post_install(i)\n");
  });

  it("skips a commented-out call", () => {
    const custom =
      "post_install do |installer|\n  # react_native_post_install(old)\n  react_native_post_install(\n    installer,\n  )\nend\n";
    const result = addCrispPostInstall(custom) as string;
    expect(result.indexOf(begin)).toBeGreaterThan(result.indexOf("  )\n"));
  });

  it("warns and leaves a Podfile without react_native_post_install unchanged", async () => {
    const custom = "target 'app' do\n  post_install do |installer|\n  end\nend\n";
    expect(await prebuildPodfile(custom)).toBe(custom);
    expect(WarningAggregator.addWarningIOS).toHaveBeenCalledWith(
      "crisp-sdk-react-native",
      expect.stringContaining(`${CRISP_POST_INSTALL}(installer)`),
    );
  });

  it("calls the function that ios/crisp_spm.rb defines and the podspec loads", () => {
    const root = join(__dirname, "../..");
    const ruby = readFileSync(join(root, "ios/crisp_spm.rb"), "utf8");
    const podspec = readFileSync(join(root, "ios/ExpoCrispSdk.podspec"), "utf8");
    expect(ruby).toContain(`CRISP_SPM_POST_INSTALL = '${CRISP_POST_INSTALL}'.freeze`);
    expect(ruby).toMatch(/^def crisp_spm_post_install\(installer\)$/m);
    expect(podspec).toContain("require_relative 'crisp_spm'");
    expect(podspec).toContain("crisp_spm_dependency(s)");
  });

  it("matches the manual step in MIGRATION.md", () => {
    const migration = readFileSync(join(__dirname, "../../MIGRATION.md"), "utf8");
    expect(migration).toContain(`    ${CRISP_POST_INSTALL}(installer)\n`);
  });
});

// Runs ios/crisp_spm.rb with stand-ins for CocoaPods and React Native: see fixtures/crisp_spm_harness.rb
describe("ios/crisp_spm.rb", () => {
  const root = join(__dirname, "../..");
  let run: {
    guard: Record<"missing" | "commented" | "called" | "oneLine", string | null>;
    dependency: Record<string, unknown>;
    patch: {
      script: string;
      idempotent: boolean;
      replacesOlderVersion: boolean;
      shellSyntaxValid: boolean;
      extensionScriptCreated: boolean;
      signatureCleanups: string[];
      frameworkMissing: { status: number; output: string };
      frameworkNotDynamic: { status: number; output: string };
    };
    onlyExtension: string | null;
    noAnchor: string | null;
    withoutCrispPod: { error: string | null; unchanged: boolean };
    reactNative089: { scriptUnchanged: boolean; guardWithoutCall: string | null; dependency: Record<string, unknown> };
  };

  beforeAll(() => {
    const work = mkdtempSync(join(tmpdir(), "crisp-spm-"));
    try {
      const output = execFileSync(
        "ruby",
        [join(__dirname, "fixtures/crisp_spm_harness.rb"), join(root, "ios/crisp_spm.rb"), work],
        { encoding: "utf8" },
      );
      run = JSON.parse(output);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });

  it("stops pod install when the Podfile does not call crisp_spm_post_install", () => {
    expect(run.guard.missing).toContain(`Add \`${CRISP_POST_INSTALL}(installer)\``);
    expect(run.guard.commented).toContain(`Add \`${CRISP_POST_INSTALL}(installer)\``);
    expect(run.guard.called).toBeNull();
    expect(run.guard.oneLine).toBeNull();
  });

  it("declares the Crisp Swift package at an exact version", () => {
    const version = readFileSync(join(root, "ios/crisp_spm.rb"), "utf8").match(/CRISP_IOS_SDK_VERSION = '([^']+)'/)![1];
    expect(run.dependency).toEqual({
      url: "https://github.com/crisp-im/crisp-sdk-ios",
      requirement: { kind: "exactVersion", version },
      products: ["Crisp"],
    });
  });

  it("embeds CrispClient before the app's embed script waits for code signing", () => {
    const { script } = run.patch;
    const call = script.indexOf("\ninstall_crisp_spm_products\n");
    expect(script.match(/^install_crisp_spm_products\(\)$/gm)).toHaveLength(1);
    expect(call).toBeGreaterThan(script.indexOf("install_crisp_spm_products()"));
    expect(call).toBeLessThan(script.indexOf('if [ "${COCOAPODS_PARALLEL_CODE_SIGN}" == "true" ]; then'));
    expect(run.patch.shellSyntaxValid).toBe(true);
    expect(run.patch.signatureCleanups).toEqual(["ExpoCrispSdk"]);
  });

  it("rewrites its block on each pod install instead of adding another", () => {
    expect(run.patch.idempotent).toBe(true);
    expect(run.patch.replacesOlderVersion).toBe(true);
  });

  it("fails the build when CrispClient.framework is missing from the build products", () => {
    expect(run.patch.frameworkMissing.status).toBe(1);
    expect(run.patch.frameworkMissing.output).toContain("error: [crisp-sdk-react-native] CrispClient.framework was not found");
    expect(run.patch.frameworkNotDynamic).toEqual({ status: 0, output: "" });
  });

  it("leaves app extensions to their host app, and stops when no app embeds the framework", () => {
    expect(run.patch.extensionScriptCreated).toBe(false);
    expect(run.onlyExtension).toContain("No app target embeds ExpoCrispSdk");
  });

  it("stops on an embed script it does not recognize, and ignores targets without the module", () => {
    expect(run.noAnchor).toContain("Unexpected embed frameworks script");
    expect(run.withoutCrispPod).toEqual({ error: null, unchanged: true });
  });

  it("leaves embedding to React Native 0.89 and later", () => {
    expect(run.reactNative089.scriptUnchanged).toBe(true);
    expect(run.reactNative089.guardWithoutCall).toBeNull();
    expect(run.reactNative089.dependency).toMatchObject({ embed_frameworks: ["CrispClient"] });
  });

  it("matches the Crisp iOS version the docs give", () => {
    const version = readFileSync(join(root, "ios/crisp_spm.rb"), "utf8").match(/CRISP_IOS_SDK_VERSION = '([^']+)'/)![1];
    // Changesets are consumed during versioning; only maintained docs describe the current SDK.
    for (const doc of ["README.md", "MIGRATION.md", "docs/API.md"]) {
      const versions = [...readFileSync(join(root, doc), "utf8").matchAll(/Crisp iOS (?:SDK )?\**(\d+\.\d+\.\d+)/g)].map((m) => m[1]);
      expect({ doc, versions: [...new Set(versions)] }).toEqual({ doc, versions: [version] });
    }
    // The release evidence also names the versions earlier runs used
    expect(readFileSync(join(root, "docs/RELEASING.md"), "utf8")).toContain(`pins Crisp iOS **${version}**`);
  });
});
