// Android 9+ blocks plain http:// in built apps (Expo Go allows it). NPM's admin port is usually
// http://<LAN or Tailscale IP>:81, and Android can't allow IP ranges selectively, so allow cleartext
// app-wide. The app still shows an "HTTP" warning on servers that don't use HTTPS.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withAndroidCleartext(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) app.$['android:usesCleartextTraffic'] = 'true';
    return cfg;
  });
};
