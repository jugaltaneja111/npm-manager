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
npm run npm-test:down         # stop; `rm -rf docker/test-npm/data docker/test-npm/letsencrypt` to wipe
```

See `docs/npm-api.md` for the verified NPM API notes and `CLAUDE.md` for architecture and conventions.

## Standalone builds (EAS): networking notes

Expo Go allows plain-HTTP and local-network access. A standalone build does not unless it is configured in `app.json`.
Phase 5 adds this for real. Until then, the shape is:

```json
{
  "expo": {
    "ios": {
      "infoPlist": {
        "NSAppTransportSecurity": { "NSAllowsLocalNetworking": true },
        "NSLocalNetworkUsageDescription": "NPM Manager connects to Nginx Proxy Manager servers on your local network."
      }
    }
  }
}
```

`NSAllowsLocalNetworking` covers `.local` and unqualified hostnames. How ATS treats plain `http://` to raw IPs
(LAN `192.168.x` or Tailscale `100.x`) needs to be verified on a real preview build in Phase 5, before we
consider a broader `NSAllowsArbitraryLoads` exception. HTTPS addresses need no exception.
