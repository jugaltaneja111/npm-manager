// Release signing for `expo prebuild` + Gradle. Secrets stay in the environment:
// ANDROID_KEYSTORE_PATH, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD.
// ANDROID_VERSION_CODE, when set, becomes the APK's versionCode.
// Debug builds keep the debug keystore. assembleRelease fails if the release keystore is missing.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = 'NPM_MANAGER_RELEASE_SIGNING';

function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('with-android-release-signing expected a Groovy app/build.gradle');
    }
    let contents = cfg.modResults.contents;
    if (contents.includes(MARKER)) return cfg;

    if (!/signingConfigs\s*\{/.test(contents)) {
      throw new Error(
        'with-android-release-signing could not find signingConfigs in app/build.gradle',
      );
    }

    contents = contents.replace(
      /signingConfigs\s*\{/,
      `signingConfigs {
        // ${MARKER}
        release {
            def storePath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (storePath) {
                storeFile file(storePath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
                storeType "PKCS12"
            }
        }`,
    );

    // Only the release build type. A bare `release { ... signingConfigs.debug` match would hit
    // signingConfigs.release first and then rewrite the debug build type instead.
    const releaseBuildType =
      /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/;
    if (!releaseBuildType.test(contents)) {
      throw new Error(
        'with-android-release-signing could not find the release buildType signingConfig',
      );
    }
    contents = contents.replace(releaseBuildType, '$1signingConfig signingConfigs.release');

    contents += `

// ${MARKER}
def npmReleaseVersionCode = System.getenv("ANDROID_VERSION_CODE")
if (npmReleaseVersionCode) {
    android.defaultConfig.versionCode Integer.parseInt(npmReleaseVersionCode)
}

gradle.taskGraph.whenReady { graph ->
    def wantsRelease = graph.allTasks.any { task ->
        def n = task.name.toLowerCase()
        n.contains("assemblerelease") || n.contains("bundlerelease")
    }
    if (!wantsRelease) return
    def missing = ["ANDROID_KEYSTORE_PATH", "ANDROID_KEYSTORE_PASSWORD", "ANDROID_KEY_ALIAS", "ANDROID_KEY_PASSWORD"].findAll { !System.getenv(it) }
    if (missing) {
        throw new GradleException("Release signing requires " + missing.join(", ") + ". Refusing to fall back to the debug keystore.")
    }
    def store = new File(System.getenv("ANDROID_KEYSTORE_PATH"))
    if (!store.isFile()) {
        throw new GradleException("Release keystore not found at " + store)
    }
}
`;

    cfg.modResults.contents = contents;
    return cfg;
  });
}

module.exports = withAndroidReleaseSigning;
