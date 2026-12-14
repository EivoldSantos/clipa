// Manifest adjustments for the Play Store build.
// - extra.bubble === false drops the floating bubble service and its permissions, so the store build
//   does not ship a specialUse foreground service or the overlay permission.
// - The app only writes videos to the gallery: Android 10+ needs no permission for that, Android 7-9
//   needs WRITE_EXTERNAL_STORAGE. Read permissions are removed via android.blockedPermissions.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const BUBBLE_SERVICE = 'expo.modules.sharebubble.BubbleService';
const BUBBLE_PERMISSIONS = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.POST_NOTIFICATIONS',
];
const WRITE = 'android.permission.WRITE_EXTERNAL_STORAGE';

module.exports = function withPlayStore(config) {
  const bubble = config.extra?.bubble !== false;
  return withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    AndroidConfig.Manifest.ensureToolsAvailable(c.modResults);
    const perms = (manifest['uses-permission'] ??= []);

    if (!perms.some((p) => p.$['android:name'] === WRITE)) {
      perms.push({ $: { 'android:name': WRITE, 'android:maxSdkVersion': '28' } });
    }

    if (!bubble) {
      for (const name of BUBBLE_PERMISSIONS) {
        const i = perms.findIndex((p) => p.$['android:name'] === name);
        const entry = { $: { 'android:name': name, 'tools:node': 'remove' } };
        if (i >= 0) perms[i] = entry;
        else perms.push(entry);
      }
      const app = manifest.application[0];
      app.service = (app.service ?? []).filter((s) => s.$['android:name'] !== BUBBLE_SERVICE);
      app.service.push({ $: { 'android:name': BUBBLE_SERVICE, 'tools:node': 'remove' } });
    }
    return c;
  });
};
