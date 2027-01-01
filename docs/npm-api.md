# Nginx Proxy Manager API: verified notes

Target versions: **2.15.1** and **2.16.0**. Production and the `npm-test` container run 2.16.0 (since 2026-09-25). The app must keep working with 2.15.

Sources:

- NPM source at tag `v2.15.1`: `backend/routes/**`, `backend/internal/token.js`, `backend/lib/error.js`, `backend/setup.js`, and the JSON schemas in `backend/schema/**`. 2.15 ships a full OpenAPI document at `backend/schema/swagger.json`, and every request body there is validated with `additionalProperties: false`.
- Live responses from `npm-test` (`http://127.0.0.1:8181`), captured 2026-09-25 after `npm run seed`.

All paths below are relative to `<server>/api`. The server address is whatever the user typed: LAN IP (`http://192.168.0.19:81`), Tailscale IP (`http://100.64.0.4:81`) or an HTTPS domain.

## ⚠️ Differences from the original spec

| Spec said                                                                   | Source/instance says                                                                                                                                                                                                                                                                                                  | What the app does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expired or invalid token → 401                                              | **No 401s at all.** `AuthError` is **400**. An expired JWT gives `400 "Token has expired"`. A malformed JWT, or one signed by a different NPM install (verified with a tampered signature), gives **500** `"Internal Error"`. A request with no token gives **404** `"Not Found - <path>"`. Permission denied is 403. | Refresh **proactively** from `expires` (1 h before `expires`). On an authenticated call, a 400 whose message is a known auth error (`Token has expired`, invalid credentials, invalid verification code) or a 401 clears the token and retries once after a fresh login. A read that gets a bare 500 `Internal Error` is treated the same way, because that is how NPM reports a token it cannot verify. Concurrent failures share that one login. A 500 with a specific reason (certbot, nginx) is not treated as auth, writes are never retried on 500, and NPM 2.17 rate-limits failed logins. The app always sends a token, so the 404 case never arises. |
| 2FA "code prompt" (shape unknown)                                           | `POST /tokens` returns `{ requires_2fa: true, challenge_token }`. Finish with `POST /tokens/2fa { challenge_token, code }` → `{ token, expires }`. The challenge token lives 5 minutes.                                                                                                                               | Show a code prompt, then call `/tokens/2fa`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Log in with a "username"                                                    | `identity` is matched **only against the user's email** (lower-cased and trimmed). Wrong credentials → `400 "Invalid email or password"`.                                                                                                                                                                             | Label the field "Email" with the hint "your NPM login email". There is no API key concept; we sign in with email + password.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Seed script changes the default `admin@example.com` / `changeme`            | 2.15 **has no default user**. `GET /api/` reports `setup: false` until a user exists. In setup mode, the first `POST /users` is accepted unauthenticated and forced to admin. (`INITIAL_ADMIN_EMAIL`/`_PASSWORD` env vars also work, but they log the password, so we don't use them.)                                | The seed creates the admin through setup mode, using credentials from `.env`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Audit log is "paginated"                                                    | `GET /audit-log` has **no paging parameters**. It returns the latest **100** rows (newest first) and accepts `?expand=user` and `?query=<search>`.                                                                                                                                                                    | Paginate on the client over the 100 rows and pass `query` for server-side search.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Let's Encrypt create payload with `letsencrypt_email` / `letsencrypt_agree` | Those fields are **gone** from the certificate `meta` schema in 2.15. `meta` allows only `dns_challenge`, `dns_provider`, `dns_provider_credentials`, `propagation_seconds`, `key_type` (`rsa`\|`ecdsa`), and `certificate`/`certificate_key` for custom certs.                                                       | Match the 2.15 schema.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## More findings (Phase 4, verified against npm-test)

- **Let's Encrypt runs inside the request.** `POST /nginx/certificates` and `POST /{id}/renew` block until
  certbot finishes. A DNS challenge waits for propagation, so the app allows 5 minutes. The account email
  is the **owner's NPM user email**; there is no email field in 2.15.
- **Certbot failures come back as `500 "Internal Error"`** with the real reason in `debug.stack`. For example:
  "The ACME server believes admin@npm-test.local is an invalid email address". `http.ts` extracts it. A failed
  request leaves no certificate row behind.
- **Never retry a write on 500.** A 500 can mean the write ran and then failed. A read that gets a bare
  500 `Internal Error` is retried once after a fresh login, because NPM uses that reply for a token it
  cannot verify. A 500 with a specific reason is not treated as auth. An auth 400 (e.g. an expired
  token) is safe to retry for any method, because the request was never executed.
- Renewing a custom (`other`) certificate: `400 "Only Let'sEncrypt certificates can be renewed"`.
- **Access lists:** `GET ?expand=items,clients` returns items with `password: ""` plus a masked `hint`. On
  `PUT`, an item with an empty password keeps that user's existing password; a non-empty one replaces it.
  Items left out are deleted. The list includes `proxy_host_count`.
- **Redirection, 404 and stream create/update do not accept `enabled`.** Use the enable/disable endpoints.
  Streams have no `domain_names` on PUT.
- **Audit log search is broken in NPM 2.15:** `query` becomes `meta LIKE '%text'` with no trailing `%`, so it
  only matches metadata that _ends_ with the text. The app searches the 100 returned rows locally instead.
  Object types: proxy-host, redirection-host, dead-host, stream, certificate, access-list, user. Actions:
  created, updated, deleted, enabled, disabled, renewed.
- **`certificate_id: "new"` on host create/update** makes NPM create the host _first_ and then run certbot.
  If certbot fails you're left with a host without SSL, plus an error. The app doesn't use it: it requests the
  certificate with `POST /nginx/certificates` for the host's domains, then saves the host with the new id.
  If the host save then fails, the new certificate stays selected in the form so a retry doesn't request it
  again (`useSaveWithCertificate`).
- `GET /nginx/certificates/dns-providers` returns 86 providers in 2.15.1, each as `{ id, name, credentials }`.
  `credentials` is the ini template the app pre-fills.

## Changes in 2.16.0 (checked against the `v2.15.1...v2.16.0` source diff and the npm-test container)

- **Per-path access lists:** each proxy host `locations[]` item takes an optional `access_list_id`. 2.15 has
  `additionalProperties: false` without it, so the app only sends the key when it is > 0. On 2.16, leaving it
  out means "none". Integration test: `proxy-hosts.test.ts` › per-path access list.
- **401 now exists:** `TokenRevokedError` (401, "Token was issued before the password was changed") for a
  token older than the user's last password change. `isAuthFailure` already treats 401 as auth, so the session
  logs in again once with the saved password. If the password changed, that fails with "Invalid email or password".
- Permission denials now return **403** instead of 404.
- Read-only log endpoints (admin only), used by the in-app log viewer:
  - `GET /api/logs/sources`
  - `GET /api/logs/tail?type=system|letsencrypt|host&host_type=proxy|redirection|dead|stream&host_id=&channel=access|error&lines=1..1000&level=&search=`
    The viewer sends `search` and, on the system log, `level`. NPM applies `level` only to the system log.
  - `GET /api/nginx/proxy-hosts/:id/logs?type=access|error` → `{ logs: string }` (last 1000 lines).
- **Dropped connections during nginx reloads:** NPM reloads nginx after every host change, which closes idle
  kept-alive connections. A request sent on one at that moment fails with a closed socket (~1% of requests during
  reloads with Node's fetch, zero with a fresh connection per request). Retried writes never hit "already in use",
  so the dropped attempt never reached NPM. The app repeats **reads** once (`request()` in `src/api/http.ts`), and
  React Query retries loads. Writes are not repeated, because on a phone that case can't be told apart from a reply
  lost mid-request. The integration setup retries every request (see `jest.setup-integration.ts`).
- Audit log sorting parameters were removed (the app never used them). Certbot is updated to 5.8.0; some DNS plugins changed.

## Errors

Every error body has this shape:

```json
{ "error": { "code": 400, "message": "Invalid email or password" } }
```

Validation failures come back as 400, with ajv messages joined by `, `. For example: `data must have required property 'forward_scheme', data/domain_names must NOT have fewer than 1 items`. Enabling a host that is already enabled, or disabling one already disabled, returns `400 "Host is already disabled"`.

## Health

`GET /` (no auth):

```json
{ "status": "OK", "setup": true, "version": { "major": 2, "minor": 15, "revision": 1 } }
```

"Test connection" uses this call. It also works against production, because it only reads.

## Tokens

| Call                   | Body                                   | Response                                                          |
| ---------------------- | -------------------------------------- | ----------------------------------------------------------------- |
| `POST /tokens`         | `{ identity, secret, scope?: "user" }` | `{ token, expires }` or `{ requires_2fa: true, challenge_token }` |
| `POST /tokens/2fa`     | `{ challenge_token, code }`            | `{ token, expires }`                                              |
| `GET /tokens` (Bearer) | none (optional `?expiry=`)             | `{ token, expires }`, a new token valid for 1 day by default      |

`expires` is an ISO timestamp, 1 day out by default. Send the token as `Authorization: Bearer <token>`.

## Hosts: proxy, redirection, 404 (dead), streams

| Resource          | Base                       | `expand`                          |
| ----------------- | -------------------------- | --------------------------------- |
| Proxy hosts       | `/nginx/proxy-hosts`       | `owner, access_list, certificate` |
| Redirection hosts | `/nginx/redirection-hosts` | `owner, certificate`              |
| 404 hosts         | `/nginx/dead-hosts`        | `owner, certificate`              |
| Streams           | `/nginx/streams`           | `owner, certificate`              |

All four resources share this pattern: `GET /` (array), `POST /` (201, object), `GET|PUT|DELETE /{id}`, `POST /{id}/enable`, `POST /{id}/disable`. Enable, disable and delete return the bare JSON `true`.

Every host object has `meta.nginx_online: boolean` and `meta.nginx_err: string|null`. The "offline" count on the dashboard comes from these fields.

### Proxy host (real response, expanded)

```json
{
  "id": 1,
  "created_on": "2026-09-25 07:33:57",
  "modified_on": "2026-09-25 07:33:57",
  "owner_user_id": 1,
  "domain_names": ["app.npm-test.local"],
  "forward_scheme": "http",
  "forward_host": "whoami.internal",
  "forward_port": 8080,
  "access_list_id": 0,
  "certificate_id": 0,
  "ssl_forced": false,
  "caching_enabled": false,
  "block_exploits": true,
  "allow_websocket_upgrade": true,
  "http2_support": false,
  "hsts_enabled": false,
  "hsts_subdomains": false,
  "trust_forwarded_proto": false,
  "advanced_config": "",
  "enabled": true,
  "locations": [],
  "meta": { "nginx_online": true, "nginx_err": null },
  "owner": {
    "id": 1,
    "email": "…",
    "name": "…",
    "nickname": "…",
    "avatar": "…",
    "roles": ["admin"],
    "is_disabled": false
  },
  "access_list": null,
  "certificate": null
}
```

- Timestamps look like `YYYY-MM-DD HH:mm:ss` (SQLite format, UTC). They are **not** ISO strings.
- Create requires `domain_names`, `forward_scheme` (`http`|`https`), `forward_host` and `forward_port`. Optional fields: `certificate_id` (a number, `0` for none, or `"new"` to request a Let's Encrypt cert inline), `ssl_forced`, `hsts_enabled`, `hsts_subdomains`, `trust_forwarded_proto`, `http2_support`, `block_exploits`, `caching_enabled`, `allow_websocket_upgrade`, `access_list_id`, `advanced_config`, `enabled`, `meta`, `locations`.
- `locations[]`: `{ id?, path, forward_scheme, forward_host, forward_port, forward_path?, advanced_config? }`.
- Update (`PUT /{id}`) accepts the same keys as create and at least one of them. The app always sends the full
  set built by `toPayload`; the integration tests round-trip an unchanged host to prove NPM accepts it.
- A domain already used by another host is refused with a 400 whose message names the domain.
- `trust_forwarded_proto` is new (not in the spec). It will appear in the edit form as "Trust Upstream Forwarded Proto".

### Redirection host

Create requires `domain_names`, `forward_scheme` (`auto`|`http`|`https`), `forward_http_code` (300–308) and `forward_domain_name`. Optional fields: `preserve_path`, `certificate_id`, `ssl_forced`, `hsts_*`, `http2_support`, `block_exploits`, `advanced_config`, `meta`.

### Stream

Create requires `incoming_port`, `forwarding_host` and `forwarding_port`. Optional fields: `tcp_forwarding`, `udp_forwarding`, `certificate_id` (TLS termination), `meta`, `domain_names`.

## Certificates: `/nginx/certificates`

- **The list response includes each custom certificate's private key** (`meta.certificate_key`) as well as
  the certificate PEM. The app's zod schema drops `meta`, so keys never reach the query cache. Don't add `meta`
  to that schema.
- `GET /?expand=owner`: an array of `{ id, provider: "letsencrypt"|"other", nice_name, domain_names, expires_on, meta, … }`.
- `POST /` requires `provider`. Also takes `nice_name`, `domain_names` and `meta` (see the table above). For a DNS challenge, set `meta.dns_challenge = true` plus `dns_provider` and `dns_provider_credentials`. List the available providers with `GET /dns-providers`.
- `POST /{id}/renew`, `DELETE /{id}`, `GET /{id}/download` (zip), `POST /{id}/upload` (multipart, custom certs).
  The upload file fields are `certificate`, `certificate_key` and optionally `certificate_intermediate`. NPM runs
  openssl on them and sets `expires_on` and `domain_names` from the certificate's CN. The seed script uses this to
  add two self-signed certificates: one expiring in 20 days, one in 365.
- Helpers: `POST /test-http` (check whether domains are reachable for the HTTP-01 challenge) and `POST /validate` (validate an uploaded custom cert).
- Let's Encrypt issuance cannot succeed on the local test instance, because no public DNS points at it. Those integration tests are skipped.

## Access lists: `/nginx/access-lists`

- `GET /?expand=owner,items,clients,proxy_hosts`, then `POST`, `GET|PUT|DELETE /{id}`.
- Body: `{ name, satisfy_any, pass_auth, items: [{ username, password }], clients: [{ address, directive: "allow"|"deny" }] }`.

## Users, reports, audit log, settings

- `GET /users?expand=permissions`, `GET|PUT|DELETE /users/{id}`, `PUT /users/{id}/auth` (change password), `PUT /users/{id}/permissions`, plus 2FA management under `/users/{id}/2fa`.
- `GET /reports/hosts` → `{ "proxy": 2, "redirection": 1, "stream": 1, "dead": 0 }`.
- `GET /audit-log?expand=user&query=…` → the latest 100 entries of `{ id, created_on, user_id, object_type, object_id, action, meta, user? }`. `GET /audit-log/{id}` returns a single entry.
- `GET /settings`, `PUT /settings/{id}`. These are out of scope for now.
- `GET /version/check` asks NPM whether a newer release exists. It is optional in the app.
