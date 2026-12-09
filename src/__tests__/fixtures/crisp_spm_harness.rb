# Runs ios/crisp_spm.rb against stand-ins for CocoaPods and React Native, without CocoaPods,
# and prints what each scenario did as JSON. Usage: ruby crisp_spm_harness.rb <crisp_spm.rb> <work dir>
require 'json'
require 'pathname'

module Pod
  module UI
    def self.puts(*); end
  end

  class Config
    attr_accessor :podfile_path

    def self.instance
      @instance ||= new
    end
  end
end

# React Native's spm_dependency (scripts/cocoapods/spm.rb): records the options it receives
def spm_dependency(_spec, **options)
  $spm_options = options
end

crisp_spm, work = ARGV
load crisp_spm

# Needs Xcodeproj: records the pods instead
$signature_cleanups = []
def crisp_spm_add_signature_cleanup(_project, target_name)
  $signature_cleanups << target_name
end

PodTarget = Struct.new(:pod_name, :name)
AggregateTarget = Struct.new(:name, :pod_targets, :embed_frameworks_script_path, :extension) do
  def requires_host_target?
    extension
  end
end
Installer = Struct.new(:aggregate_targets, :pods_project)

# The end of a CocoaPods 1.16 "[CP] Embed Pods Frameworks" script
EMBED_SCRIPT = <<~'SH'.freeze
  #!/bin/sh
  set -e
  set -u
  set -o pipefail
  install_framework()
  {
    echo "installed $1"
  }
  if [[ "$CONFIGURATION" == "Release" ]]; then
    install_framework "${BUILT_PRODUCTS_DIR}/React.framework"
  fi
  if [ "${COCOAPODS_PARALLEL_CODE_SIGN}" == "true" ]; then
    wait
  fi
SH

def error_of
  yield
  nil
rescue StandardError => e
  e.message
end

def guard_error(work, name, podfile)
  path = File.join(work, "Podfile.#{name}")
  File.write(path, podfile)
  Pod::Config.instance.podfile_path = Pathname(path)
  error_of { crisp_spm_check_podfile }
end

def script_at(work, name, contents = EMBED_SCRIPT)
  path = File.join(work, "#{name}-frameworks.sh")
  File.write(path, contents)
  Pathname(path)
end

def app_target(work, name, pods = ['ExpoCrispSdk'], script = EMBED_SCRIPT)
  AggregateTarget.new(name, pods.map { |pod| PodTarget.new(pod, pod) }, script_at(work, name, script), false)
end

def extension_target(work, name)
  # CocoaPods writes no embed script for an app extension
  AggregateTarget.new(name, [PodTarget.new('ExpoCrispSdk', 'ExpoCrispSdk')], Pathname(File.join(work, "#{name}-frameworks.sh")), true)
end

# Runs the embed function the hook adds, with the frameworks found in build_dir
def run_embed_function(script_path, build_dir)
  script = File.read(script_path)
  function = script[/^install_crisp_spm_products\(\)\n\{\n.*?^\}\n/m]
  command = "set -eo pipefail\ninstall_framework() { echo \"installed $1\"; }\n#{function}install_crisp_spm_products\n"
  env = { 'PODS_CONFIGURATION_BUILD_DIR' => build_dir, 'OBJROOT' => build_dir, 'PLATFORM_NAME' => 'iphoneos' }
  output = IO.popen(env, ['bash', '-c', command], err: %i[child out], &:read)
  { 'status' => $?.exitstatus, 'output' => output }
end

result = {}

result['guard'] = {
  'missing' => guard_error(work, 'missing', "post_install do |installer|\nend\n"),
  'commented' => guard_error(work, 'commented', "post_install do |installer|\n  # crisp_spm_post_install(installer)\nend\n"),
  'called' => guard_error(work, 'called', "post_install do |installer|\n  crisp_spm_post_install(installer)\nend\n"),
  'oneLine' => guard_error(work, 'one-line', "post_install do |i| react_native_post_install(i); crisp_spm_post_install(i) end\n"),
}

crisp_spm_dependency(nil)
result['dependency'] = $spm_options

app = app_target(work, 'Pods-app')
extension = extension_target(work, 'Pods-ShareExtension')
installer = Installer.new([app, extension], nil)
crisp_spm_post_install(installer)
once = File.read(app.embed_frameworks_script_path)
crisp_spm_post_install(installer)
twice = File.read(app.embed_frameworks_script_path)
File.write(app.embed_frameworks_script_path, twice.sub(/crisp-sdk-ios \d+\.\d+\.\d+/, 'crisp-sdk-ios 0.0.0'))
crisp_spm_post_install(installer)
after_bump = File.read(app.embed_frameworks_script_path)

empty_build = File.join(work, 'build-empty')
static_build = File.join(work, 'build-static')
Dir.mkdir(empty_build)
Dir.mkdir(static_build)
Dir.mkdir(File.join(static_build, 'CrispClient.framework'))
File.write(File.join(static_build, 'CrispClient.framework', 'CrispClient'), "not a dynamic library\n")

result['patch'] = {
  'script' => once,
  'idempotent' => once == twice,
  'replacesOlderVersion' => once == after_bump,
  'shellSyntaxValid' => system('bash', '-n', app.embed_frameworks_script_path.to_s),
  'extensionScriptCreated' => File.exist?(extension.embed_frameworks_script_path),
  'signatureCleanups' => $signature_cleanups.uniq,
  'frameworkMissing' => run_embed_function(app.embed_frameworks_script_path, empty_build),
  'frameworkNotDynamic' => run_embed_function(app.embed_frameworks_script_path, static_build),
}

result['onlyExtension'] = error_of { crisp_spm_post_install(Installer.new([extension_target(work, 'Pods-Widget')], nil)) }
result['noAnchor'] = error_of { crisp_spm_post_install(Installer.new([app_target(work, 'Pods-odd', ['ExpoCrispSdk'], "#!/bin/sh\n")], nil)) }
other = app_target(work, 'Pods-other', ['ExpoModulesCore'])
result['withoutCrispPod'] = {
  'error' => error_of { crisp_spm_post_install(Installer.new([other], nil)) },
  'unchanged' => File.read(other.embed_frameworks_script_path) == EMBED_SCRIPT,
}

# React Native 0.89 and later embed Swift package frameworks themselves
module SPMManager
  EMBED_FUNCTION = 'install_spm_framework'.freeze
end
rn089 = app_target(work, 'Pods-rn089')
crisp_spm_post_install(Installer.new([rn089], nil))
crisp_spm_dependency(nil)
result['reactNative089'] = {
  'scriptUnchanged' => File.read(rn089.embed_frameworks_script_path) == EMBED_SCRIPT,
  'guardWithoutCall' => guard_error(work, 'rn089', "post_install do |installer|\nend\n"),
  'dependency' => $spm_options,
}

puts JSON.generate(result)
