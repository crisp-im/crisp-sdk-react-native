# Installs the Crisp iOS SDK through Swift Package Manager.
#
# Crisp iOS 3.1.2 and later are not on CocoaPods trunk, which became read-only on
# December 2, 2026. The podspec asks React Native to add the `Crisp` Swift package
# to the ExpoCrispSdk pod (`spm_dependency`, React Native 0.75 and later).
#
# React Native 0.88 and earlier link the package but do not embed its dynamic
# framework, `CrispClient`, in the app, which then crashes at launch with
# "Library not loaded: @rpath/CrispClient.framework/CrispClient". React Native
# 0.89 embeds it. `crisp_spm_post_install` fills the gap on earlier versions,
# using the same approach as React Native 0.89 (scripts/cocoapods/spm.rb): it
# adds the framework to the app's "[CP] Embed Pods Frameworks" script.
#
# Call `crisp_spm_post_install(installer)` in the Podfile's post_install block,
# after `react_native_post_install(...)`. The Expo config plugin adds the call;
# `pod install` stops if it is missing and React Native does not embed the framework.

CRISP_IOS_SDK_URL = 'https://github.com/crisp-im/crisp-sdk-ios'.freeze
CRISP_IOS_SDK_VERSION = '3.2.0'.freeze
CRISP_SPM_POD_NAME = 'ExpoCrispSdk'.freeze
CRISP_SPM_FRAMEWORK = 'CrispClient'.freeze
CRISP_SPM_POST_INSTALL = 'crisp_spm_post_install'.freeze
CRISP_SPM_EMBED_FUNCTION = 'install_crisp_spm_products'.freeze
CRISP_SPM_SIGNATURE_PHASE_NAME = '[Crisp] Remove duplicate Swift package xcframework signatures'.freeze

# Whether React Native embeds Swift package frameworks itself (0.89 and later).
def crisp_spm_react_native_embeds_frameworks?
  defined?(SPMManager::EMBED_FUNCTION) ? true : false
end

# Declares the Crisp Swift package on the pod. Called from ExpoCrispSdk.podspec.
def crisp_spm_dependency(spec)
  unless defined?(spm_dependency)
    raise "[crisp-sdk-react-native] The Crisp iOS SDK is installed with Swift Package Manager, " \
          "which needs React Native 0.75 or later (spm_dependency is not defined)."
  end

  crisp_spm_check_podfile

  options = {
    url: CRISP_IOS_SDK_URL,
    requirement: { kind: 'exactVersion', version: CRISP_IOS_SDK_VERSION },
    products: ['Crisp'],
  }
  # `Crisp` is a static library product: only CrispClient is a dynamic framework.
  options[:embed_frameworks] = [CRISP_SPM_FRAMEWORK] if crisp_spm_react_native_embeds_frameworks?
  spm_dependency(spec, **options)
end

# Without the post_install call, the app builds but crashes at launch: stop `pod install` instead.
def crisp_spm_check_podfile
  return if crisp_spm_react_native_embeds_frameworks?

  podfile = Pod::Config.instance.podfile_path
  return if podfile.nil? || !File.exist?(podfile)
  # A call on a line that is not commented out
  return if File.read(podfile).match?(/^[^#\n]*\b#{CRISP_SPM_POST_INSTALL}\b/)

  raise "[crisp-sdk-react-native] Add `#{CRISP_SPM_POST_INSTALL}(installer)` to the post_install block of " \
        "#{podfile}, after react_native_post_install(...). Without it, the app crashes at launch. " \
        "Expo apps: add \"crisp-sdk-react-native\" to plugins in app.json and run npx expo prebuild"
end

# Shell function added to the app's embed frameworks script. `install_framework`
# is CocoaPods' own function in that script: it copies, strips and signs.
CRISP_SPM_EMBED_FUNCTION_SOURCE = <<~'SH'.freeze
  install_crisp_spm_products()
  {
    local dir
    for dir in "${PODS_CONFIGURATION_BUILD_DIR}" "${PODS_CONFIGURATION_BUILD_DIR}/PackageFrameworks" "${OBJROOT}/UninstalledProducts/${PLATFORM_NAME}"; do
      if [ -d "$dir/CrispClient.framework" ]; then
        # Not `file | grep -q`: with pipefail, grep exiting early on a universal binary's
        # multi-line description fails the pipeline and the framework would be skipped.
        local description
        description="$(file -b "$dir/CrispClient.framework/CrispClient")"
        if [[ "$description" == *"dynamically linked"* ]]; then
          install_framework "$dir/CrispClient.framework"
        fi
        return
      fi
    done
    echo "error: [crisp-sdk-react-native] CrispClient.framework was not found in the build products, the app would crash at launch"
    exit 1
  }
SH

def crisp_spm_post_install(installer)
  # React Native 0.89 and later embed the framework and remove the duplicate signature themselves
  return if crisp_spm_react_native_embeds_frameworks?

  marker = "# Crisp iOS SDK #{CRISP_IOS_SDK_URL} #{CRISP_IOS_SDK_VERSION}"
  anchor = /^if \[ "\$\{COCOAPODS_PARALLEL_CODE_SIGN\}" == "true" \]; then$/
  embedded = false

  pod_target_names = []
  installer.aggregate_targets.each do |aggregate_target|
    crisp_pod_targets = aggregate_target.pod_targets.select { |pod_target| pod_target.pod_name == CRISP_SPM_POD_NAME }
    next if crisp_pod_targets.empty?

    pod_target_names |= crisp_pod_targets.map(&:name)
    # App extensions have no embed script: the host app embeds their frameworks
    next if aggregate_target.requires_host_target?

    script_path = aggregate_target.embed_frameworks_script_path
    unless File.exist?(script_path)
      raise "[crisp-sdk-react-native] #{aggregate_target.name} has no embed frameworks script " \
            "(#{script_path}): CrispClient.framework cannot be embedded and the app would crash at launch."
    end

    script = File.read(script_path)
    # An earlier install already added the function: replace it, so a version change rewrites the
    # script, an input of the embed phase, and the phase runs again.
    script = script.sub(/^# Crisp iOS SDK .*?\n#{CRISP_SPM_EMBED_FUNCTION} *\n/m, '')
    unless script.match?(anchor)
      raise "[crisp-sdk-react-native] Unexpected embed frameworks script #{script_path}: " \
            "CrispClient.framework cannot be embedded and the app would crash at launch."
    end

    addition = "#{marker}\n#{CRISP_SPM_EMBED_FUNCTION_SOURCE}#{CRISP_SPM_EMBED_FUNCTION}\n"
    File.write(script_path, script.sub(anchor) { "#{addition}#{$&}" })
    Pod::UI.puts "[crisp-sdk-react-native] Embedding the Crisp iOS SDK in #{aggregate_target.name}"
    embedded = true
  end

  return if pod_target_names.empty?
  unless embedded
    raise "[crisp-sdk-react-native] No app target embeds #{CRISP_SPM_POD_NAME}: CrispClient.framework " \
          "cannot be embedded and the app would crash at launch."
  end

  pod_target_names.each { |name| crisp_spm_add_signature_cleanup(installer.pods_project, name) }
end

# Backport of React Native 0.89: Xcode writes a binary target's xcframework signature to both the
# shared products dir and the pod's build dir, and Xcode 26 archives fail on the duplicate. The pod
# is not affected when React Native builds it into the shared products dir (static library pods).
def crisp_spm_add_signature_cleanup(project, target_name)
  target = project.targets.find { |t| t.name == target_name }
  return if target.nil?
  return if target.build_configurations.all? do |config|
    target.build_settings(config.name)['CONFIGURATION_BUILD_DIR'] == '${PODS_CONFIGURATION_BUILD_DIR}'
  end
  return if target.shell_script_build_phases.any? { |phase| phase.name == CRISP_SPM_SIGNATURE_PHASE_NAME }

  # Not `project.new`: in post_install, CocoaPods' UUID generator can return a UUID already in use
  uuid = project.generate_uuid
  uuid = project.generate_uuid while project.objects_by_uuid.key?(uuid)
  phase = Xcodeproj::Project::Object::PBXShellScriptBuildPhase.new(project, uuid)
  phase.initialize_defaults
  phase.name = CRISP_SPM_SIGNATURE_PHASE_NAME
  target.build_phases << phase
  phase.shell_script = 'rm -f "${CONFIGURATION_BUILD_DIR}"/*.xcframework-*.signature'
  phase.always_out_of_date = '1'
end
