@AGENTS.md

# NPM Manager: project notes

This is an iOS/iPadOS app (Expo SDK 58, expo-router, TypeScript strict) for managing one or more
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
| `npm run npm-test:up` / `npm-test:down`          | start or stop the disposable NPM 2.16.0 container                                                           |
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
- `src/resources/`: one `HostDef` per NPM host type (redirection, 404, streams) with its row, detail
  and form. `components/host-screens.tsx` turns a def into list/detail/new/edit screens, and the route files
  are one-liners. Proxy hosts, certificates and access lists have their own screens, but they use the same
  `ResourceList`, `detail-parts`, `FormShell`/`TextField`/`SslFormSection` and `use-resource` hooks.
- `src/store/settings.ts` holds the lock and theme settings (Keychain) and `locked` (memory only). `components/lock-gate.tsx`
  sits over the whole app in the root layout.
- `src/lib/sections.ts` lists the app sections, shared by the iPad sidebar and the iPhone dashboard links.
- `src/lib/`: pure helpers: query client, dates, dashboard maths, and `proxy-host-form.ts` (zod form schema,
  host → form → payload mapping, filters). `src/components/`: shared UI (`form-controls.tsx` holds
  Section/Field/ToggleRow/Segmented/PickerRow/Button).
- Query keys always start with `['server', serverId, ...]` so a server's cache can be dropped in one go.
- `scripts/seed-test-npm.ts`: runs with Node's native TS stripping (Node ≥ 22.18). Only erasable TS syntax is allowed there.
- `docker/test-npm/`: compose file for the test instance. Its data lives in the Docker named volumes
  `npm-test_data` / `npm-test_letsencrypt`, never in the project folder: the container writes root-owned
  files that crash Metro's watcher (EACCES) and Prettier.

## Decisions

- The spec targets iOS, but the user also tests in **Expo Go on Android**, so every iOS-only API needs a fallback:
  icons go through `components/icon.tsx` (SF Symbol on iOS, Material Symbol on Android, never bare
  `SymbolView` with an SF name), `PickerRow` uses `ActionSheetIOS` on iOS and a list dialog elsewhere,
  and the 2FA prompt uses `Alert.prompt` on iOS and `promptForText` (`TextPromptHost` in the root layout)
  elsewhere. `src/__tests__/android-fallbacks.test.tsx` runs these paths with `Platform.OS = 'android'`.
- A failed background refetch must never replace what's on screen: edit and detail screens show a blocking `ErrorView`
  only when `query.error && !query.data`. Detail screens add `StaleNotice`; edit forms stay mounted so typed input survives.
  Don't use `keepPreviousData` across servers: it would show one server's hosts while acting on another.
- Forms scroll with `FormScrollView` (`components/form-scroll.tsx`), which handles the iOS keyboard and scrolls to the first
  field with an error. Wrap submit handlers in `attempted(...)`. `Field` and `BoxField` register themselves; anything else that
  shows a validation error needs `useErrorAnchor`. Form screens need a solid header, so offset 0 is the top:
  iOS 26+ headers are see-through by default since SDK 58, so the root layout's `compact` options set `headerTransparent: false`
  on form and detail screens. Section lists keep the system header and rely on `contentInsetAdjustmentBehavior="automatic"`.
- Refs to RN components use the instance types (`ViewInstance`, `TextInstance`, `ScrollViewInstance`), not `View` / `Text` (RN 0.88 strict types).
- Theme: always use `@/hooks/use-color-scheme` or `useTheme`, not React Native's `useColorScheme`, or the Settings choice
  (`appearance`: system / light / dark) is ignored.
- After saving or deleting, screens call `goBackOr(fallbackHref)` (`lib/navigation.ts`), never bare
  `router.back()`, because a form opened directly (deep link) has nothing to go back to.
- Query keys per server: `proxy-hosts`, `redirection-hosts`, `dead-hosts`, `streams`, `certificates`
  (summary: dashboard and pickers), `certificate-details`, `access-lists` (detailed),
  `access-list-names` (picker), `audit-log`, `dns-providers`. Every mutation invalidates `['server', id]`.
- Host forms (proxy, redirection, 404) can request a new Let's Encrypt certificate inline: picker value
  `NEW_CERTIFICATE` (-1) plus `le_*` form fields, validated by `newCertificateRules`, saved via
  `useSaveWithCertificate` (certificate first, then host). `sslPayload` throws if -1 ever reaches the API.
- The proxy host form mirrors NPM's web dialog (user request): `components/web-form.tsx` (FormCard, FormTabs,
  BoxTextField, SelectBox, BoundSwitch, FormFooter) and `components/ssl-tab.tsx`. Tabs are Details / Custom
  Locations / SSL / gear (Advanced); a failed validation jumps to the first tab with an error and marks it red.
  A location's "Forward Hostname / IP" takes `host/path` like NPM's UI; `splitHostPath` splits it for the API.
  `SelectBox` opens its choices in the form, right below the box, like NPM (user request); `PickerRow` still uses the action sheet.
  Redirection / 404 / stream forms still use the grouped iOS `Section` style.
- Phase 5 build config: `eas.json` (development needs `expo-dev-client`, not installed; preview = internal/ad hoc,
  Android apk; production auto-increments, `appVersionSource: remote`). iOS ATS: `NSAllowsArbitraryLoads` only (user-approved: http to any address, e.g. `http://npm.home.lan`; adding
  `NSAllowsLocalNetworking` would make iOS ignore it). Android cleartext is allowed app-wide by the local `plugins/with-android-cleartext.js` (no extra dependency). Icons are original placeholders drawn
  with jimp-compact. Don't use the nginx or NPM logos (trademarks).
- App lock: `expo-local-authentication` with passcode fallback. It locks at launch and after 60s in the
  background, and covers content while the app is inactive (app switcher). **Face ID does not work in
  Expo Go on iOS** (Expo docs); there it falls back to the passcode. The `faceIDPermission` plugin config
  is already in `app.json` for the EAS build.
- `Button` calls `onPress` without returning its promise, so a handler waiting on a dialog doesn't block
  the press (RNTL v14 awaits returned promises).
- iPad layout is built in React (`Sidebar` in the root layout plus list/detail panes in `proxy-hosts/index`
  when width ≥ 768), not with `expo-router/unstable-split-view`. That module is alpha (checked in SDK 57), root-only, and
  its headers can't be customised (we need search bars and +/Edit buttons).
  The detail pane only shows when it fits beside the sidebar (`useHasDetailPane`). In iPad portrait with the sidebar open
  the list is full width and rows push the detail screen.
- Proxy host detail screens read from the list query cache, so an optimistic toggle updates list and detail
  together. Mutations invalidate `['server', id]`, which also refreshes the dashboard.
- Swipe rows use RNGH `ReanimatedSwipeable`. The root layout wraps everything in `GestureHandlerRootView`.
- Jest runs two projects in `jest.config.js`: `unit` (default `npm test`) and `integration` (needs npm-test running).
- After changing dependencies, run `npx npm@10 install --package-lock-only` and check `npm ci` in a clean clone: this server's npm 9 can
  write a lockfile that `npm ci` (used by the IPA workflow) rejects.
- `babel.config.js` is added explicitly, because Jest needs it to transform RN's Flow sources.
- The unit Jest project mocks Worklets and Reanimated with the mocks they ship (`jest.setup.ts`), plus RNGH's `jestSetup`.
  The project uses Reanimated's Jest resolver (it wraps the worklets one). Without it Reanimated's mock throws on load,
  expo-router's testing library hides that, and rows fail with `isSharedValue is not a function`. Tests that render swipe rows need `GestureHandlerRootView` in their wrapper.
  `jest.setup-after-env.ts` raises timeouts for cold runs and filters one mock-only RNGH warning.
  RNTL v14's `render`/`fireEvent` are async, so always `await` them.
- Server metadata lives in SecureStore rather than AsyncStorage, which avoids a dependency outside the stack. The list is tiny.
- A bare IP or host typed without a port gets `:81` (NPM's admin port). A dotted hostname defaults to https, including when a port is given (`npm.example.com:8443`).
- Log viewer (NPM 2.16+ `/logs/tail`): `components/log-viewer.tsx`, routes `logs/index` (system / Let's Encrypt) and
  `logs/[hostType]/[hostId]` (from each host's "View logs"). Older servers answer 404 and the screen says so; non-admins get 403.
- `request()` repeats a GET once after a dropped connection (nginx reloads close kept-alive sockets). Never repeat writes.
- Production runs NPM 2.16.0 (was 2.15.1), and the app must work with both. Per-location `access_list_id` is sent only when > 0 (2.15 rejects the key).
- NPM 2.15 API quirks the client must handle (details in `docs/npm-api.md`): no 401s (expired → 400, malformed → 500,
  missing → 404), so refresh proactively from `expires`. `NpmSession.call` retries once after a fresh login on a real
  auth 400/401, or on a read that gets a bare 500 Internal Error (unverifiable token). Concurrent failures share
  that login. A 500 with a specific reason is not treated as auth, and writes are never retried on 500. 2FA goes through
  `POST /tokens/2fa`. Login `identity` must be the email. The audit log is capped at 100 rows with no paging.
