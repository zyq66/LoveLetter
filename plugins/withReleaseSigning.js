const { withAppBuildGradle } = require('expo/config-plugins');

const PROPERTY_BLOCK = `
// LoveLetter release signing values are supplied by scripts/build-android-release.sh.
// The keystore password never lives in the repository or generated Android project.
def loveLetterReleaseStoreFile = System.getenv("LOVELETTER_RELEASE_STORE_FILE") ?: findProperty("LOVELETTER_RELEASE_STORE_FILE")
def loveLetterReleaseStorePassword = System.getenv("LOVELETTER_RELEASE_STORE_PASSWORD") ?: findProperty("LOVELETTER_RELEASE_STORE_PASSWORD")
def loveLetterReleaseKeyAlias = System.getenv("LOVELETTER_RELEASE_KEY_ALIAS") ?: findProperty("LOVELETTER_RELEASE_KEY_ALIAS")
def loveLetterReleaseKeyPassword = System.getenv("LOVELETTER_RELEASE_KEY_PASSWORD") ?: findProperty("LOVELETTER_RELEASE_KEY_PASSWORD")
def loveLetterReleaseSigningConfigured = [
    loveLetterReleaseStoreFile,
    loveLetterReleaseStorePassword,
    loveLetterReleaseKeyAlias,
    loveLetterReleaseKeyPassword,
].every { value -> value != null && !value.toString().trim().isEmpty() }
`;

const RELEASE_CONFIG = `
        release {
            if (loveLetterReleaseSigningConfigured) {
                storeFile rootProject.file(loveLetterReleaseStoreFile)
                storePassword loveLetterReleaseStorePassword
                keyAlias loveLetterReleaseKeyAlias
                keyPassword loveLetterReleaseKeyPassword
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, configWithGradle => {
    if (configWithGradle.modResults.language !== 'groovy') {
      throw new Error('LoveLetter release signing currently supports Groovy build.gradle only.');
    }

    let contents = configWithGradle.modResults.contents;

    if (!contents.includes('def loveLetterReleaseStoreFile')) {
      const anchor = /^def jscFlavor = .*$/m;
      if (!anchor.test(contents)) {
        throw new Error('Unable to find the jscFlavor anchor in android/app/build.gradle.');
      }
      contents = contents.replace(anchor, match => `${match}\n${PROPERTY_BLOCK.trimEnd()}`);
    }

    if (!contents.includes('loveLetterReleaseSigningConfigured) {')) {
      const signingConfigs = /(    signingConfigs \{\n        debug \{[\s\S]*?\n        \})(\n    \})/;
      if (!signingConfigs.test(contents)) {
        throw new Error('Unable to find signingConfigs.debug in android/app/build.gradle.');
      }
      contents = contents.replace(signingConfigs, `$1${RELEASE_CONFIG}$2`);
    }

    if (!contents.includes('signingConfig signingConfigs.release')) {
      const debugSigning = 'signingConfig signingConfigs.debug';
      const lastDebugSigning = contents.lastIndexOf(debugSigning);
      if (lastDebugSigning < 0) {
        throw new Error('Unable to find the release signingConfig in android/app/build.gradle.');
      }
      contents = `${contents.slice(0, lastDebugSigning)}signingConfig signingConfigs.release${contents.slice(lastDebugSigning + debugSigning.length)}`;
    }

    configWithGradle.modResults.contents = contents;
    return configWithGradle;
  });
};
