# Remote server login — plan & contract <!-- req:remote-server-login-0001 -->

Preserved contract detail (former plan: remote-server-login.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:remote-server-login-0002 -->

Status: slice 1 (registry model) + slice 2a API layer (client-local <!-- req:remote-server-login-0003 -->
registry store, pure CRUD/select/move ops, per-server session state
machine + teardown, login plan argv, health/version probe; 14 unit
tests). Endpoint plumbing, switcher UI, SSH bootstrap runner and
identity mapping remain later slices.

Coordination: this branch owns the client-side remote-server <!-- req:remote-server-login-0004 -->
registry/session/probe API (`plugins/remote/functions/remote-servers/`). The coordinator's
`agent/remote-host-shell` owns server-side SSH execution hosts
(`packages/server/src/hosts/`, credential session, RemotePanel) — a server
reaching hosts, not a client logging in to a server; no overlap.
The picker UI (`agent/server-picker-ui`) consumes this API.
Requirement: to fix the host shell, the user logs
in from the client to any remote environment — wherever the server
runs — via the actual system login or an SSH key; multiple servers
supported; our server is not hardcoded.

## Contract <!-- req:remote-server-login-0005 -->

A **remote server** is a whole Dockflow environment, distinct from <!-- req:remote-server-login-0006 -->
an SSH **host** a server can reach. The client owns a registry of
remote servers (`plugins/remote/functions/remote-servers/`):

- `RemoteServerEntry { id, name, origin, authMethod, transport, ssh, <!-- req:remote-server-login-0007 -->
  color, icon }`; `authMethod: 'ssh-key' | 'system-login'`;
  `transport: 'direct' | 'ssh-forward' | 'tailscale'`.
- The registry starts **empty**. No server is built in, default, or <!-- req:remote-server-login-0008 -->
  hardcoded; a current deployment may be offered once as a removable
  prefilled entry, never as code.
- Origins carry no credentials; non-http(s) origins are refused. <!-- req:remote-server-login-0009 -->
  SSH targets refuse shell metacharacters and leading-dash values
  (option injection). No password/passphrase is stored anywhere;
  keys live in the OS keychain / SSH agent.
- Every client endpoint derives from the selected entry's origin <!-- req:remote-server-login-0010 -->
  (`resolveRemoteServerEndpoints`): auth, tRPC, health, terminal
  and watch WebSockets re-point together on switch.
- Presentation (name, color, icon, order, visibility, default, <!-- req:remote-server-login-0011 -->
  test-before-switch) is adjustable through the normal
  customisation/settings system; no profile special cases.

## Slices <!-- req:remote-server-login-0012 -->

1. **Registry model** (this change): pure types, junk-tolerant <!-- req:remote-server-login-0013 -->
   normalisation, endpoint derivation, SSH login target, unit tests.
2. **Endpoint plumbing**: auth client, tRPC link, watch/LSP/terminal <!-- req:remote-server-login-0014 -->
   WebSockets and every relative `/api/*` call derive from the
   active entry; query cache keyed/reset per server id so data
   never leaks across servers; health/version handshake before a
   switch completes.
3. **Server switcher UI**: selection at startup and in the shell <!-- req:remote-server-login-0015 -->
   (ordinary shell element), add/edit/delete/test/import from
   `~/.ssh/config`, EN/CS/SK, empty-registry first-run state that
   asks for a server instead of assuming one.
4. **SSH bootstrap (Tauri/companion)**: system OpenSSH from the <!-- req:remote-server-login-0016 -->
   client — host-key TOFU fingerprint confirmation, key/agent auth,
   system password via OS prompt only and never stored,
   `ssh -N -L` forward to the remote loopback Dockflow server,
   configurable check/start command, teardown on switch/logout.
   Web client: direct/tailscale origins only, login happens on that
   server; it never pretends to SSH from the browser.
5. **Server identity mapping**: a verified system login (SSH proof <!-- req:remote-server-login-0017 -->
   or PAM) maps to the account + host access on that server.
   Client-asserted usernames are never trusted; revocation and
   audit included. Highest-risk slice, lands last.
6. **Harden SSH-out** (independent, do early): reject leading-dash / <!-- req:remote-server-login-0018 -->
   whitespace / control characters in hostname, username, alias and
   proxyJump in `validate-host-draft`, server zod and `ssh-args`,
   with regression tests; full host edit UI (identity/proxyJump)
   shared by HostSwitcher and RemotePanel.

## Risks <!-- req:remote-server-login-0019 -->

SSH option injection, MITM without host-key TOFU, cross-origin <!-- req:remote-server-login-0020 -->
cookie/CORS/CSRF for direct origins, cache leakage across servers,
tunnel port collisions, server version/API mismatch, credential
storage, account-global active host surprising other clients.
Fixed means verified in the live client against two distinct
servers, not headless checks alone.

## Server config (slice 2B) <!-- req:remote-server-login-0021 -->

The server side of the same contract: a Dockflow server is reachable <!-- req:remote-server-login-0022 -->
at an operator-chosen origin, configured by env only
(`packages/server/src/resolve-server-config.ts`, resolved once at startup,
invalid/unsafe values fail fast):

- `HOST`/`PORT` bind the API server (default loopback `127.0.0.1:3001`; <!-- req:remote-server-login-0023 -->
  legacy `API_HOST`/`API_PORT` honoured).
- `PUBLIC_URL` is the client-facing origin (legacy `BETTER_AUTH_URL`); <!-- req:remote-server-login-0024 -->
  production derives it from `HOST`/`PORT` when unset, dev keeps the
  Rsbuild origin. Better Auth `baseURL` and `trustedOrigins` derive
  from it plus loopback and `TRUSTED_ORIGINS` extras.
- `BETTER_AUTH_SECRET` is required (32+ random chars) in production <!-- req:remote-server-login-0025 -->
  or on a non-loopback bind; placeholder values refuse startup.
- Sign-up is `DOCKFLOW_SIGNUP=bootstrap` by default: only the first <!-- req:remote-server-login-0026 -->
  account (the machine owner) can register, optionally limited to
  `DOCKFLOW_OWNER_EMAIL`; `closed` refuses all, `open` is legacy.
  Enforced in the Better Auth user-create hook, so email and social
  sign-up share the guard.
- When a built client exists (`CLIENT_DIST`, default `dist`), the <!-- req:remote-server-login-0027 -->
  API server serves it same-origin with SPA fallback; `/api/*` never
  falls through to static files.
- `setup.status` returns only the account item to signed-out <!-- req:remote-server-login-0028 -->
  callers; gateway/provider/backup/vault state requires sign-in.
Status: slice 1 (registry model) + slice 2A (endpoint plumbing: <!-- req:remote-server-login-0029 -->
active-endpoint store, auth/tRPC/WS/SSE/relative-`/api` derivation,
per-server cache/mirror namespaces, switch teardown/epoch,
health/version handshake). Switcher UI and server config are
separate tracks; nothing selects a server yet, so same-origin
behaviour is unchanged until slice 3 wires selection.
2. **Endpoint plumbing** (slice 2A, this change): auth client <!-- req:remote-server-login-0030 -->
   (fetch-time origin rewrite), tRPC link, watch/LSP/terminal
   WebSockets, ACP SSE, chat transport and every relative `/api/*`
   call derive from the active entry (`active-endpoint.ts`); a
   switch bumps the endpoint epoch, runs teardown (LSP sockets
   close, session refetches), remounts the provider tree with a
   fresh query cache, and namespaces mirrors/caches `serverId:userId`
   (same-origin keeps legacy keys); `handshakeRemoteServer` probes
   `/api/health` credential-free before a switch, version optional
   until the server reports one. Remaining: server-relative URLs
   inside tRPC payloads (e.g. artwork) and M3U export paths.

## Host-shell finish (2026-12-28) <!-- req:remote-server-login-0031 -->

Slice 4 runner landed: the Tauri shell spawns system OpenSSH <!-- req:remote-server-login-0032 -->
(`apps/native/src/ssh_runner.rs`: `ssh_probe`, `ssh_tunnel_start`,
`ssh_tunnel_stop`; argv re-validated natively, `-o` allowlist, stdin
closed, no password/passphrase ever accepted). Client wiring
(`connect-remote-server.ts` + `ssh-login/ssh-runner.ts`): probe
`id -un` proves the system login, TOFU trust persists per server
(`ssh-login/known-host-keys.ts`, fingerprint only; a changed key is
a hard mismatch until forgotten out of band / server removed), the
one accept-new retry runs only after that decision, then the
`ssh -N -L` tunnel starts on a per-server derived local port so a
switch proves the new server before the old tunnel is retired; a
failed candidate tunnel is torn down and the old server stays live.
Disconnect stops the tunnel. `needs-auth` (endpoint moved, no
session on that server) shows its dialog at shell level with
sign-in against that origin + recheck; the host-key prompt dialog
is mounted there too. Web client: no runner, honest
`ssh-bootstrap-unavailable`.

Remaining for live two-server proof: Tauri build/run on a desktop <!-- req:remote-server-login-0033 -->
(no Rust on the VM), two reachable Dockflow servers with SSH-key
access, identity mapping (slice 5: verified system login -> account
on that server; until then sign-in is that server's own account
login), and system-login password prompts (OpenSSH/OS-owned only;
the runner's closed stdin means key/agent auth is the working path).

## Native first-run pairing (issue #1915) <!-- req:remote-server-login-0034 -->

Native first run seeds the configurable local server <!-- req:remote-server-login-0035 -->
`http://127.0.0.1:3001` active and persisted, never the Tauri asset
origin; a registry poisoned with the asset origin recovers to that
seed. Endpoints initialize from the persisted registry before first
render, and startup restore still connects the persisted server so
the outcome reaches the one canonical session store
(`remote-session-state.ts`) every unit and dialog reads: connected,
`needs-auth` with the shell-level sign-in dialog, or a visible
error — never a black unpaired shell. The server trusts the exact
Tauri shell origins for credentialed CORS/CSRF; the shell origin is
never a passkey RP.
