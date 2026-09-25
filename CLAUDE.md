@AGENTS.md

# NPM Manager: project notes

This is an iOS/iPadOS app (Expo SDK 57, expo-router, TypeScript strict) for managing one or more
Nginx Proxy Manager instances. The full brief is in `docs/spec.md`, and the verified API is in `docs/npm-api.md`.

## Hard rules

- **Never write to production NPM** (container `nginx-proxy-manager`, port 81 on home-vps). At most, read `GET /api/`.
  All writes, seeding and integration tests go to `npm-test` (port 8181).
- Phases 1–4 are **Expo Go only**, so no custom native modules. Ask before adding any dependency outside the stack.
- Secrets live in `expo-secure-store` only. Never log tokens, passwords or auth headers.
- **Login model:** a server is an address (LAN IP, Tailscale IP or `https://` domain) plus the NPM login
  (email + password). There is no API key or token field in the UI. The app obtains, refreshes and re-obtains tokens itself.

## Commands

| Command                                          | What it does                                                                                                |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `npm run dev` / `dev:mesh`                       | Metro on port 8081 for home Wi-Fi (`192.168.0.19`) / Tailscale (`100.64.0.4`). `dev:tunnel` is the fallback |
| `npm run check`                                  | typecheck + lint + unit tests                                                                               |
| `npm run typecheck` / `lint` / `test` / `format` | individual checks                                                                                           |
| `npm run npm-test:up` / `npm-test:down`          | start or stop the disposable NPM 2.15.1 container                                                           |
| `npm run seed`                                   | create the admin from `.env` and sample hosts on npm-test (idempotent)                                      |
| `npm run test:integration`                       | Jest `integration` project (`tests/integration/`) against npm-test                                          |

## Layout

- `src/app/`: expo-router routes only. Tests do **not** go here, or they'd become routes.
- `src/__tests__/`: unit/component tests (jest-expo/ios + RNTL).
- `src/api/`: `http.ts` (the single fetch wrapper: timeout, error normalisation, zod validation), `auth.ts`
  (health/login/2FA/refresh), `session.ts` (`NpmSession`: per-server token lifecycle), `schemas.ts`, `url.ts`
  (address normalisation), and one module per resource (`proxy-hosts.ts`, `hosts.ts` (dashboard summaries),
  `certificates.ts`, `access-lists.ts`, `reports.ts`).
- `src/storage/secrets.ts`: SecureStore wrapper plus `memoryStore` for tests. Keys are `srv_<id>_password` and `srv_<id>_token`.
- `src/store/servers.ts`: Zustand store for server metadata and the active id, persisted to SecureStore (`servers_v1`).
  It never holds the password.
- `src/hooks/`: `useActiveSession`, `useDashboard`, `useTwoFactorPrompt` (iOS `Alert.prompt`), `useIsWide`,
  and `use-proxy-hosts.ts` (list query, optimistic toggle, save and delete mutations).
- `src/lib/`: pure helpers: query client, dates, dashboard maths, and `proxy-host-form.ts` (zod form schema,
  host → form → payload mapping, filters). `src/components/`: shared UI (`form-controls.tsx` holds
  Section/Field/ToggleRow/Segmented/PickerRow/Button).
- Query keys always start with `['server', serverId, ...]` so a server's cache can be dropped in one go.
- `scripts/seed-test-npm.ts`: runs with Node's native TS stripping (Node ≥ 22.18). Only erasable TS syntax is allowed there.
- `docker/test-npm/`: compose file for the test instance. `data/` and `letsencrypt/` are gitignored.

## Decisions

- The spec targets iOS, but the user also tests in **Expo Go on Android**, so every iOS-only API needs a fallback:
  icons go through `components/icon.tsx` (SF Symbol on iOS, Material Symbol on Android, never bare
  `SymbolView` with an SF name), `PickerRow` uses `ActionSheetIOS` on iOS and a list dialog elsewhere,
  and the 2FA prompt uses `Alert.prompt` on iOS and `promptForText` (`TextPromptHost` in the root layout)
  elsewhere. `src/__tests__/android-fallbacks.test.tsx` runs these paths with `Platform.OS = 'android'`.
- `Button` calls `onPress` without returning its promise, so a handler waiting on a dialog doesn't block
  the press (RNTL v14 awaits returned promises).
- iPad layout is built in React (`Sidebar` in the root layout plus list/detail panes in `proxy-hosts/index`
  when width ≥ 768), not with `expo-router/unstable-split-view`. That module is alpha in SDK 57, root-only, and
  its headers can't be customised (we need search bars and +/Edit buttons).
- Proxy host detail screens read from the list query cache, so an optimistic toggle updates list and detail
  together. Mutations invalidate `['server', id]`, which also refreshes the dashboard.
- Swipe rows use RNGH `ReanimatedSwipeable`. The root layout wraps everything in `GestureHandlerRootView`.
- Jest runs two projects in `jest.config.js`: `unit` (default `npm test`) and `integration` (needs npm-test running).
- `babel.config.js` is added explicitly, because Jest needs it to transform RN's Flow sources.
- The unit Jest project uses the worklets resolver plus the Reanimated mock, and RNGH's `jestSetup`.
  `jest.setup-after-env.ts` raises timeouts for cold runs and filters one mock-only RNGH warning.
  RNTL v14's `render`/`fireEvent` are async, so always `await` them.
- Server metadata lives in SecureStore rather than AsyncStorage, which avoids a dependency outside the stack. The list is tiny.
- A bare IP or host typed without a port gets `:81` (NPM's admin port). A dotted hostname without a scheme defaults to https.
- NPM 2.15 API quirks the client must handle (details in `docs/npm-api.md`): no 401s (expired → 400, malformed → 500,
  missing → 404), so refresh proactively from `expires`. `NpmSession.call` retries once after a fresh login on an auth 400 or any 500. 2FA goes through `POST /tokens/2fa`. Login `identity` must be
  the email. The audit log is capped at 100 rows with no paging.
