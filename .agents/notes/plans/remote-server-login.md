# Remote server login — plan & contract

Status: slice 1 (registry model) + slice 2A (endpoint plumbing:
active-endpoint store, auth/tRPC/WS/SSE/relative-`/api` derivation,
per-server cache/mirror namespaces, switch teardown/epoch,
health/version handshake). Switcher UI and server config are
separate tracks; nothing selects a server yet, so same-origin
behaviour is unchanged until slice 3 wires selection.
Requirement (Patrik, 2026-12-28): to fix the host shell, the user logs
in from the client to any remote environment — wherever the server
runs — via the actual system login or an SSH key; multiple servers
supported; our server is not hardcoded.

## Current state (verified 2026-12-28, dev `1e8bb59c`)

Dockflow is server-centric SSH-out, the inverse of the requirement:
one already-running server (whichever origin served the page:
`src/lib/auth-client.ts` baseURL = `window.location.origin`, tRPC
relative `/api/trpc`, terminal/watch/LSP WebSockets on
`window.location.host`) authenticates a Dockflow account (Better
Auth email/password + OAuth, `src/server/auth.ts`), gates host
access per account (`src/server/host-access.ts`), then SSHes from
that server to target hosts (`src/server/hosts/`, `HostInfo` in
`src/lib/host-types.ts`, registry in that server's Postgres).
SSH keys/agent/config belong to the server process user, never the
client. There is no client-side server registry, no OS/PAM or
SSH-key login, no bootstrap/tunnel, and the active host is global
per account. Tauri is scaffold-only with a hardcoded devUrl.

## Contract

A **remote server** is a whole Dockflow environment, distinct from
an SSH **host** a server can reach. The client owns a registry of
remote servers (`src/lib/remote-servers/`):

- `RemoteServerEntry { id, name, origin, authMethod, transport, ssh,
  color, icon }`; `authMethod: 'ssh-key' | 'system-login'`;
  `transport: 'direct' | 'ssh-forward' | 'tailscale'`.
- The registry starts **empty**. No server is built in, default, or
  hardcoded; a current deployment may be offered once as a removable
  prefilled entry, never as code.
- Origins carry no credentials; non-http(s) origins are refused.
  SSH targets refuse shell metacharacters and leading-dash values
  (option injection). No password/passphrase is stored anywhere;
  keys live in the OS keychain / SSH agent.
- Every client endpoint derives from the selected entry's origin
  (`resolveRemoteServerEndpoints`): auth, tRPC, health, terminal
  and watch WebSockets re-point together on switch.
- Presentation (name, color, icon, order, visibility, default,
  test-before-switch) is adjustable through the normal
  customisation/settings system; no profile special cases.

## Slices

1. **Registry model** (this change): pure types, junk-tolerant
   normalisation, endpoint derivation, SSH login target, unit tests.
2. **Endpoint plumbing** (slice 2A, this change): auth client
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
3. **Server switcher UI**: selection at startup and in the shell
   (ordinary shell element), add/edit/delete/test/import from
   `~/.ssh/config`, EN/CS/SK, empty-registry first-run state that
   asks for a server instead of assuming one.
4. **SSH bootstrap (Tauri/companion)**: system OpenSSH from the
   client — host-key TOFU fingerprint confirmation, key/agent auth,
   system password via OS prompt only and never stored,
   `ssh -N -L` forward to the remote loopback Dockflow server,
   configurable check/start command, teardown on switch/logout.
   Web client: direct/tailscale origins only, login happens on that
   server; it never pretends to SSH from the browser.
5. **Server identity mapping**: a verified system login (SSH proof
   or PAM) maps to the account + host access on that server.
   Client-asserted usernames are never trusted; revocation and
   audit included. Highest-risk slice, lands last.
6. **Harden SSH-out** (independent, do early): reject leading-dash /
   whitespace / control characters in hostname, username, alias and
   proxyJump in `validate-host-draft`, server zod and `ssh-args`,
   with regression tests; full host edit UI (identity/proxyJump)
   shared by HostSwitcher and RemotePanel.

## Risks

SSH option injection, MITM without host-key TOFU, cross-origin
cookie/CORS/CSRF for direct origins, cache leakage across servers,
tunnel port collisions, server version/API mismatch, credential
storage, account-global active host surprising other clients.
Fixed means verified in Patrik's live client against two distinct
servers, not headless checks alone.
