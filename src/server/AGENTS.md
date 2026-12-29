# src/server — agent notes

Root rules: [`../../.agents/AGENTS.md`](../../.agents/AGENTS.md) (binding).
This file adds only server-local gotchas; keep it short, prune stale lines.
Form follows function.

- Processing lives here, client renders UI (formula calc, parsing,
  search, git, DB, AI, browser proxy). Exceptions: keychain vault
  crypto (zero-knowledge) and UI state.
- Every tRPC procedure auto-projects as an MCP tool — new procedures
  need host-access gating where they touch host/files/DB/secrets, and
  destructive/secret tools keep two-step confirmation.
- Path/SSRF guards are shared, never re-implemented per panel:
  `workspace-path.ts` (requested + symlink-resolved; `data/`, `.git/`,
  `.postgres-data/` refused), `upstream-url.ts` (per-hop redirect
  checks; fake-IP DNS shape exempted exactly), `fetch-upstream.ts`
  is the one upstream fetch, `readBodyWithCap` before buffering.
- Terminal PTY env is an allowlist (`terminal-env.ts`), never
  `process.env`. `.env` holds server secrets only; per-user API
  keys/passwords live in the Keychain, encrypted per user
  (ciphertext server-side). Secrets never reach agent or logs.
- Serving hosts: the desktop host scaffold (`.dev/ops/host/`) serves
  the live client and auto-updates to `dev`; the VM systemd stack
  is stopped (timers only, `.dev/ops/ensure-stack.sh --hygiene-only`).
  systemd units have no HOME and no proxy env: resolve tool
  binaries relative to source, never `~/...`; outbound TLS needs
  the egress proxy the units set. After unit edits re-render with
  `.dev/ops/ensure-stack.sh --render-only DIR` and verify the diff.
- Schema/procedure changes land on `dev` and the serving host
  classifies the update (API restart for server/db/deps,
  `db:push` for schema only; production schema changes go through
  reviewed migrations, `db:push` refuses production). Verify
  `curl -s http://127.0.0.1:5173/api/health` on the serving host.
- Auth + server config are lazy (`getAuth()`/`getServerConfig()` in `auth.ts`): importing auth/the tRPC router never requires `DATABASE_URL`/`BETTER_AUTH_SECRET`, even in production (CI smokes enumerate procedures with no `.env`); construction/config throw without them, `index.ts` calls both at startup (fail fast).
- Read-only SQL stays single-statement engine-enforced on every engine;
  internal tables hidden unless owner reveals them. Regression checks:
  `.dev/scripts/security-smoke.ts`, `.dev/scripts/streaming-caps-smoke.ts`.
- Server origin/config is env-only via `resolve-server-config.ts`
  (HOST/PORT/PUBLIC_URL/TRUSTED_ORIGINS, secret fail-fast, sign-up
  bootstrap guard, built client served from CLIENT_DIST); no
  deployment origin is hardcoded in server code.
- CORS/CSRF is `cors.ts`, gated in `index.ts` before routing:
  TRUSTED_ORIGINS is the exact-origin allowlist for credentialed
  remote clients (never `*` with credentials; empty = same-origin
  only), preflight + Private-Network-Access handled, untrusted
  mutations/WebSocket upgrades/SSE refused 403, no-Origin
  (non-browser) requests pass. `/api/health` alone stays `*`
  without credentials. Session-cookie SameSite derives in
  `resolve-server-config.ts` (https PUBLIC_URL + trusted client
  origin => None; Secure; `DOCKFLOW_COOKIE_SAMESITE` overrides,
  misconfig warns/fails fast at startup).
- Passkey RP config is `resolve-passkey-config.ts`: explicit PASSKEY_RP_ID/PASSKEY_ORIGIN (validated fail-closed) or derived from the single https trusted origin / localhost PUBLIC_URL; `authProviders` returns `passkeyOrigins` and the client shows passkey UI only on those origins.
