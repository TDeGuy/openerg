const { withAndroidManifest } = require('expo/config-plugins');

// Android 12+ can scan for the PM5 without location (neverForLocation). Android 11 and older still need
// ACCESS_FINE_LOCATION for BLE scans, so that permission is capped at API 30.
module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    for (const p of c.modResults.manifest['uses-permission'] ?? []) {
      const name = p.$['android:name'];
      if (name === 'android.permission.ACCESS_FINE_LOCATION') p.$['android:maxSdkVersion'] = '30';
      if (name === 'android.permission.BLUETOOTH_SCAN') p.$['android:usesPermissionFlags'] = 'neverForLocation';
    }
    return c;
  });
