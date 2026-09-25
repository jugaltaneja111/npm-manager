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
- `src/lib/`: shared non-UI helpers (query client). `src/constants/theme.ts` holds colours and spacing.
- `src/api/` (Phase 2): the fetch wrapper plus one module per resource, with zod schemas.
- `scripts/seed-test-npm.ts`: runs with Node's native TS stripping (Node ≥ 22.18). Only erasable TS syntax is allowed there.
- `docker/test-npm/`: compose file for the test instance. `data/` and `letsencrypt/` are gitignored.

## Decisions

- Jest runs two projects in `jest.config.js`: `unit` (default `npm test`) and `integration` (needs npm-test running).
- `babel.config.js` is added explicitly, because Jest needs it to transform RN's Flow sources.
- NPM 2.15 API quirks the client must handle (details in `docs/npm-api.md`): no 401s (expired → 400, malformed → 500,
  missing → 404), so refresh proactively from `expires`. 2FA goes through `POST /tokens/2fa`. Login `identity` must be
  the email. The audit log is capped at 100 rows with no paging.
