// Signs release builds with the upload key when its Gradle properties exist. The keystore and
// passwords live outside the repo, in %USERPROFILE%\.gradle\gradle.properties:
//   CLIPA_UPLOAD_STORE_FILE=C:/caminho/clipa-upload.jks
//   CLIPA_UPLOAD_KEY_ALIAS=clipa-upload
//   CLIPA_UPLOAD_STORE_PASSWORD=...
//   CLIPA_UPLOAD_KEY_PASSWORD=...
// Without them, release builds keep the debug key (fine for sideloading, rejected by Play).
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// with-release-signing';
const SIGNING = `
        ${MARKER}
        if (project.hasProperty('CLIPA_UPLOAD_STORE_FILE')) {
            upload {
                storeFile file(CLIPA_UPLOAD_STORE_FILE)
                storePassword CLIPA_UPLOAD_STORE_PASSWORD
                keyAlias CLIPA_UPLOAD_KEY_ALIAS
                keyPassword CLIPA_UPLOAD_KEY_PASSWORD
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    let gradle = c.modResults.contents;
    if (gradle.includes(MARKER)) return c;
    gradle = gradle.replace(/signingConfigs \{/, (m) => m + SIGNING);
    gradle = gradle.replace(
      /(release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
      "$1signingConfig project.hasProperty('CLIPA_UPLOAD_STORE_FILE') ? signingConfigs.upload : signingConfigs.debug"
    );
    if (!gradle.includes('signingConfigs.upload')) throw new Error('with-release-signing: build.gradle layout changed');
    c.modResults.contents = gradle;
    return c;
  });
};
