# Project: NPM Manager — iOS/iPadOS app for Nginx Proxy Manager

You are building a React Native + Expo app that manages one or more **Nginx Proxy Manager (NPM)** instances through NPM's REST API. I will test on my iPhone 15 and iPad Air M1 using **Expo Go**, and later produce an `.ipa` with **EAS Build**. There is no Mac and no iOS Simulator in this workflow — do not suggest either.

Work in phases (below). At the end of each phase: run typecheck, lint and tests, commit to git with a clear message, and tell me exactly what to test on my device.

---

## 1. Environment

- Host: my Linux home server ("home-vps"), Ubuntu 24.04, Docker installed.
- My production NPM runs in Docker on this same machine. **Never modify, restart or send write requests to the production NPM instance or its container.** Read its version if useful, nothing more.
- My devices reach this server over a Headscale (Tailscale-compatible) mesh. home-vps mesh IP: `100.64.0.4`. The iPhone and iPad are on the same mesh.
- Project directory: `~/projects/npm-manager` (create it).

## 2. Tech stack

- **Expo** (latest stable SDK), **TypeScript** in strict mode, **expo-router** for navigation.
- **TanStack Query** for all server data (caching, refetch, optimistic toggles).
- **zod** to validate every API response; show a clear error when validation fails rather than crashing.
- **react-hook-form** + zod for the edit forms.
- **expo-secure-store** for credentials and tokens (never AsyncStorage for secrets).
- **Zustand** (or React context) for light app state such as the active server.
- Testing: **Jest** + **React Native Testing Library** for components; API client tests against a real test NPM container (see section 6).
- ESLint + Prettier.

**Hard constraint for Phases 1–4:** use only libraries that work in **Expo Go** (no custom native modules), so I can test instantly by scanning a QR code. If a feature needs native code, stop and tell me before adding it.

## 3. NPM API — verify, don't guess

NPM's API is not formally documented. Before writing the API client, **read the NPM source on GitHub** (`NginxProxyManager/nginx-proxy-manager`: the backend routes and JSON schema folders) and match the exact paths, fields and payloads for the version my test instance runs. Also compare against real responses from the test instance. Record what you find in `docs/npm-api.md`.

Expected surface (confirm each):

- `GET /api/` — status and version
- `POST /api/tokens` with `{ identity, secret }` → `{ token, expires }`; `GET /api/tokens` refreshes the token. Send `Authorization: Bearer <token>`. Handle expiry by refreshing, then re-login if refresh fails. If the server responds with a two-factor challenge, handle it with a code prompt.
- Proxy hosts: `/api/nginx/proxy-hosts` (list with `?expand=owner,access_list,certificate`, create, update `/{id}`, delete `/{id}`, `/{id}/enable`, `/{id}/disable`)
- Redirection hosts `/api/nginx/redirection-hosts`, 404 hosts `/api/nginx/dead-hosts`, streams `/api/nginx/streams` — same CRUD/enable/disable pattern
- Certificates `/api/nginx/certificates` — list, create (Let's Encrypt HTTP and DNS challenge), renew `/{id}/renew`, delete
- Access lists `/api/nginx/access-lists`
- Users `/api/users`, audit log `/api/audit-log`, host counts `/api/reports/hosts`

Build a typed client in `src/api/` with one module per resource and one shared fetch wrapper (base URL, token injection, timeout, error normalisation, 401 → refresh/relogin).

## 4. Features

**Servers (multi-instance)**

- Add, edit and remove NPM servers: name, base URL (e.g. `https://npm.example.com` or `http://100.64.0.4:81`), email and password.
- "Test connection" button that shows the NPM version on success and a readable error on failure.
- Switch the active server from anywhere in the app.

**Dashboard**

- Counts per host type, enabled/disabled/offline, and certificates expiring within 30 days (highlighted).

**Proxy hosts (main screen)**

- Search and filter (enabled/disabled, SSL/no SSL); pull to refresh.
- Enable/disable toggle with an optimistic update and rollback on error.
- Detail and edit form covering domain names, forward scheme, host and port, certificate picker, Force SSL, HTTP/2, HSTS (+ subdomains), Block Common Exploits, Websockets, Caching, access list, custom locations and the advanced nginx config (monospace text area).
- Create and delete with confirmation.

**Other resources:** redirection hosts, streams, 404 hosts, certificates (with expiry and renew), access lists — list, detail, create/edit/delete following the same patterns.

**Audit log:** read-only paginated list.

**UX**

- Native iOS feel: large titles, swipe actions on list rows (enable/disable, delete), haptics on toggles, light and dark mode.
- **iPad:** a sidebar + list + detail split layout on wide screens; single stack on iPhone.
- Accessibility labels on interactive elements and support for Dynamic Type.

## 5. Security

- Credentials and tokens in `expo-secure-store` only. Never log tokens, passwords or full auth headers, even in dev.
- Offer an optional Face ID lock on app open (`expo-local-authentication`, which works in Expo Go).
- Allow `http://` for LAN/mesh addresses, but show a warning badge on servers using plain HTTP.
- Put a note in the README on configuring `NSAppTransportSecurity` (allowing local networking) and `NSLocalNetworkUsageDescription` in `app.json` for EAS builds, since Expo Go's defaults differ from a standalone build.
- No credentials in the repo. Use `.env.example` for test-instance settings and gitignore `.env`.

## 6. Test NPM instance (for integration tests)

Create `docker/test-npm/docker-compose.yml` running a **separate, disposable** NPM container:

- Its own volumes under `docker/test-npm/data`, never my production data.
- Non-conflicting host ports, e.g. `8081:80`, `8444:443`, `8181:81`.
- A distinct container name such as `npm-test`.

Write `scripts/seed-test-npm.ts`, which logs in to the test instance, changes the default admin credentials to values from `.env`, and creates sample proxy hosts, redirection hosts, a stream and an access list. Integration tests run against this instance only. SSL creation tests may fail on a local instance, so mock or skip those and say so.

## 7. Running on my device

- Start the dev server so my devices can reach it over the mesh:
  `REACT_NATIVE_PACKAGER_HOSTNAME=100.64.0.4 npx expo start`
  Add this as an `npm run dev` script. Fall back to `--tunnel` if that fails.
- I open Expo Go on the iPhone or iPad and scan the QR code.
- After each phase, give me a short on-device checklist of what to tap and what I should see.

## 8. Phases

1. **Scaffold:** Expo + TypeScript + expo-router, linting and tests, test NPM container and seed script, API docs from source (`docs/npm-api.md`).
2. **Core:** servers screen, auth/token handling, typed API client with zod, dashboard.
3. **Proxy hosts:** full list/detail/edit/create/delete and toggles, iPad split layout.
4. **Remaining resources:** redirection hosts, streams, 404 hosts, certificates, access lists, audit log, Face ID lock, polish.
5. **Build:** `eas.json` with `development`, `preview` (internal distribution) and `production` profiles, app icon/splash placeholders, and README instructions for `eas build -p ios --profile preview`. Stop and ask me before running any EAS command that needs my Apple credentials.

## 9. Working rules

- Keep `CLAUDE.md` at the repo root up to date with architecture, commands and decisions.
- Small, focused commits. Don't leave the app in a broken state between commits.
- If the NPM source contradicts this prompt, follow the source and tell me.
- Ask before adding any dependency outside the stack above.
- Never touch the production NPM container, its data or its config.
