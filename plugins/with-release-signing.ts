// Signs Android release builds (APK and AAB) with the upload key, read from environment variables at
// build time. The key never enters the repo: CI decodes it from a GitHub secret.
//
//   ANDROID_UPLOAD_STORE_FILE      path to the keystore file
//   ANDROID_UPLOAD_STORE_PASSWORD  its password
//   ANDROID_UPLOAD_KEY_ALIAS       the key's alias
//   ANDROID_UPLOAD_KEY_PASSWORD    the key's password
//
// Without ANDROID_UPLOAD_STORE_FILE a release build keeps React Native's default debug key: fine for
// a test APK, never for a store upload (the AAB workflow refuses to run without the key).
import { withAppBuildGradle, type ConfigPlugin } from 'expo/config-plugins';

const MARKER = '// carfind: release signing';

const BLOCK = `
${MARKER}
android {
    signingConfigs {
        upload {
            def uploadStore = System.getenv('ANDROID_UPLOAD_STORE_FILE')
            if (uploadStore) {
                storeFile file(uploadStore)
                storePassword System.getenv('ANDROID_UPLOAD_STORE_PASSWORD')
                keyAlias System.getenv('ANDROID_UPLOAD_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_UPLOAD_KEY_PASSWORD')
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv('ANDROID_UPLOAD_STORE_FILE')) {
                signingConfig signingConfigs.upload
            }
        }
    }
}
`;

const withReleaseSigning: ConfigPlugin = (config) =>
  withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('with-release-signing: expected a Groovy android/app/build.gradle');
    }
    if (!cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += BLOCK;
    }
    return cfg;
  });

export default withReleaseSigning;
