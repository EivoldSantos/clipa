// Windows only: the default CMake 3.22.1 ships Ninja 1.10, which fails on object paths > 260 chars
// ("Filename longer than 260 characters"). CMake 4.1.2 ships Ninja 1.12, which handles them when
// Windows LongPathsEnabled=1. CMake 4 rejects cmake_minimum_required < 3.5 (expo-sqlite declares
// 3.4.1), so every native module also gets -DCMAKE_POLICY_VERSION_MINIMUM=3.5.
// Skipped elsewhere: EAS builds on Linux, which has no path limit and no CMake 4.1.2 installed.
const { withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

const CMAKE_VERSION = '4.1.2';
const MARKER = '// with-windows-cmake';
const SNIPPET = `
${MARKER}
subprojects { subproject ->
  ['com.android.application', 'com.android.library'].each { id ->
    subproject.plugins.withId(id) {
      subproject.android.defaultConfig.externalNativeBuild.cmake.arguments '-DCMAKE_POLICY_VERSION_MINIMUM=3.5'
    }
  }
}
`;

module.exports = function withWindowsCmake(config) {
  if (process.platform !== 'win32') return config;
  config = withGradleProperties(config, (c) => {
    c.modResults = c.modResults.filter((p) => !(p.type === 'property' && p.key === 'android.cmakeVersion'));
    c.modResults.push({ type: 'property', key: 'android.cmakeVersion', value: CMAKE_VERSION });
    return c;
  });
  return withProjectBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes(MARKER)) c.modResults.contents += SNIPPET;
    return c;
  });
};
