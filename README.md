# NPM Manager

This is an iPhone and iPad app for managing [Nginx Proxy Manager](https://nginxproxymanager.com/) servers. It's built with Expo and TypeScript.

Add a server by its address plus your NPM login:

- LAN IP, e.g. `http://192.168.0.19:81`
- Tailscale / Headscale IP, e.g. `http://100.64.0.4:81`
- HTTPS domain, e.g. `https://npm.example.com`

The app signs in with your NPM email and password and handles tokens itself. You never paste an API key.

## Run on your device (Expo Go)

```bash
npm install
npm run dev          # home Wi-Fi: phone loads from 192.168.0.19:8081
npm run dev:mesh     # away: phone on Tailscale loads from 100.64.0.4:8081
# or: npm run dev:tunnel
```

Open the Camera app or Expo Go on the iPhone or iPad (same Wi-Fi for `dev`, Tailscale on for `dev:mesh`) and scan the QR code.

## Development

```bash
npm run check                 # typecheck + lint + unit tests
cp .env.example .env          # test-instance credentials (never production)
npm run npm-test:up           # disposable NPM 2.15.1 on :8181 (UI/API), :8480, :8444
npm run seed                  # admin user + sample hosts
npm run test:integration
npm run npm-test:down         # stop; add `-v` to the compose command to wipe its volumes
```

See `docs/npm-api.md` for the verified NPM API notes and `CLAUDE.md` for architecture and conventions.

## Install on iPhone / iPad (EAS Build)

`eas.json` has three profiles:

| Profile       | What it builds                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------- |
| `preview`     | A normal app for your own registered devices (ad hoc, "internal distribution"). This is the one to use.          |
| `production`  | App Store / TestFlight build; the build number increments automatically.                                         |
| `development` | A dev client that replaces Expo Go. It needs `expo-dev-client` installed first, which is not in the project yet. |

You need a paid **Apple Developer Program** membership: iOS won't install internal builds without one.
No Mac is needed; EAS builds in the cloud and manages the certificates and provisioning profile.

```bash
npx eas-cli@latest login                 # your Expo account
npx eas-cli@latest init                  # once: links this folder to an EAS project (adds the projectId to app.json)
npx eas-cli@latest device:create         # once per device: open the link on the iPhone and iPad to register them
npx eas-cli@latest build -p ios --profile preview
```

The build command asks for your Apple ID the first time, then creates the distribution certificate and an ad hoc
profile that contains the registered devices. When it finishes, open the build page on the iPhone or iPad (or scan
its QR code) and tap **Install**. A device registered later needs a new build.

For Android, `npx eas-cli@latest build -p android --profile preview` produces an `.apk` you can install directly.

### Sideloading without an Apple Developer account

`.github/workflows/ios-unsigned.yml` builds an **unsigned `.ipa`** on a GitHub Actions Mac (Actions tab →
"iOS unsigned IPA" → Run workflow, then download the artifact). Sideload it with SideStore, AltStore or Sideloadly,
which sign it with your normal Apple ID. With a free Apple ID the app expires after 7 days (refresh to renew) and at most
3 sideloaded apps can be active. macOS minutes are free on public repos. On private repos they come out of the monthly
allowance at 10× the Linux rate.

### Networking in a standalone build

Expo Go allows everything. A real build follows App Transport Security, configured in `app.json`:

```json
"ios": {
  "infoPlist": {
    "NSAppTransportSecurity": { "NSAllowsLocalNetworking": true },
    "NSLocalNetworkUsageDescription": "NPM Manager connects to your Nginx Proxy Manager servers on your local network."
  }
}
```

- `NSAllowsLocalNetworking` allows plain `http://` to **IP addresses** (LAN `192.168.x.x`, Tailscale `100.x.x.x`),
  `.local` names and single-word hostnames. Since iOS 17, IP addresses need this key; without it they're blocked.
- `https://` addresses need nothing.
- Plain `http://` to a **dotted hostname** such as `http://npm.home.lan` is still blocked. Use the IP, or HTTPS.
- The first connection to a LAN address shows iOS's **Local Network** permission prompt, using the text above.
  If you deny it, turn it back on in Settings → Privacy & Security → Local Network → NPM Manager.
- Android 9+ blocks plain `http://` in built apps. `plugins/with-android-cleartext.js` turns that back on
  app-wide, because Android can't allow "any LAN IP" selectively. Servers without HTTPS still show the app's HTTP warning.
