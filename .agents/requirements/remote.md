---
title: Remote requirements
status: partial
updated: 2026-12-30
---

# Remote

Status: partial (PRD §5.22). Slices 1–6 of the plan are merged —
managed per-account Tailscale client plus SSH host management in one
tab. Open gap: live login verification is a PLAN TODO row, and a
Dockflow host-update mechanism is under review
(PRD §10). Userspace networking limits are stated in the panel:
host-wide exit-node/subnet routing needs a kernel TUN daemon (system
mode).

## Purpose

The `remote` panel connects this Dockflow to the user's tailnet and
manages SSH hosts, so anyone running Dockflow opens it from any of
their Tailscale devices at a stable MagicDNS HTTPS URL, shared by
link and QR, and reaches their machines from the same tab.

## Behaviour and interfaces

- Tailscale section: availability/mode (managed, system, none),
  connect by login URL or auth key, status and peers with ping,
  whois, per-peer connection detail (direct address or DERP relay,
  traffic, tags, last-seen), serve HTTPS share link/QR and serve
  mappings, funnel as explicit opt-in, exit-node selection and
  advertising, subnet-route advertising with approval readout, DNS
  status, account switching, Tailnet Lock status, SSH-server toggle,
  daemon health warnings, certificate domains, key-expiry warnings,
  netcheck diagnostics, Taildrop send/receive, bug-report ID, and an
  update check that only reports (dry-run), plus an explicit
  Update-now action when one is available (managed: checksum-verified
  reinstall of the latest binaries, stopping managed daemons so the
  node respawns on the updated binary; system: the CLI's own updater).
- SSH hosts section: list, active-host switch, add/edit/delete/test,
  import ssh config; a tailnet peer becomes an SSH host in one click,
  and the host switcher menu gains "Open Remote…". `hosts.list` pages
  by keyset cursor on `(created_at, id)` (database.md §22, local host
  on the first page only); the switcher and this panel page through
  every host via `fetchAllHostPages`, gate `hosts-keyset.test.ts`.
- Tools register through the global toolbar, omnibar, context menus,
  and keybindings; EN/CS/SK throughout.

## API, data and persistence

- Shared types `packages/client/src/lib/tailscale-types.ts` (`TailscaleStatus`,
  `TailscalePeer`). tRPC `remote.*` (host-access gated, auto-projected
  as MCP tools): `tailscaleStatus`, `tailscaleInstall`,
  `tailscaleUp`, `tailscaleLoginUrl`, `tailscaleDown`,
  `tailscaleLogout`, `tailscaleServe`, `tailscaleFunnel`,
  `tailscalePing`, `tailscaleSetExitNode`, `tailscalePrefs`,
  `tailscaleNetcheck`, `tailscaleWhois`, Taildrop procedures,
  `tailscaleSetRoutes`, `tailscaleAdvertiseExitNode`,
  `tailscaleDnsStatus`, `tailscaleServeMapping`,
  `tailscaleAccounts`, `tailscaleSwitchAccount`,
  `tailscaleLockStatus`, `tailscaleBugReport`,
  `tailscaleUpdateCheck`, `tailscaleUpdateApply`, and `peerToSshHost`. SSH host management
  stays `hosts.*`, presented in the same panel.
- The engine is upstream `tailscaled`/`tailscale`: managed download
  into `data/tailscale/bin/` on explicit user action (system install
  as fallback, `DOCKFLOW_TAILSCALE_BIN` override), one
  userspace-networking daemon per account with isolated state and
  LocalAPI socket under `data/tailscale/<userId>/`, supervised with
  capped-backoff restart and a per-account SOCKS5 tailnet egress.
  Serve config persists in node state; SSH hosts persist in Postgres
  (`ssh_hosts`, `user_active_host`).

## Configuration

Serve port and path, hostname, login server (Headscale), advertised
routes/exit node, accept-routes/DNS, shields-up, and the SSH-server
toggle are panel configuration persisted in node state; the binary
source is host configuration (`DOCKFLOW_TAILSCALE_BIN`, then managed,
then PATH). Panel behaviour follows shell settings and profile
layers; there is no dedicated `remote` namespace in `settings.yaml`
beyond `remote.autoForwardPorts`.

## Invariants and security

- Every `remote.*` and `hosts.*` procedure is host-access gated and
  scoped to the signed-in account; one account's node identity, peers,
  and hosts never surface to another.
- Serve is tailnet-only; funnel (public internet) is off by default
  and requires an explicit toggle with a plain warning. Node state
  under `data/tailscale/<userId>/` is credential-grade; auth keys are
  AES-256-GCM encrypted at rest and never returned or logged.
- Control goes through CLI argv against the account socket — no shell
  interpolation; peer hostnames and advertised CIDRs are validated
  (the whole route set is refused on any invalid entry), Taildrop is
  size-capped and basename-only, and managed install downloads only
  from `pkgs.tailscale.com` over HTTPS with a size cap.

## Verification

`.dev/scripts/remote-smoke.ts` and `.dev/scripts/hosts-smoke.ts` cover status
parsing, procedure gating, and host management; `bun run verify`
gates unit tests, format, and UI screenshots. Live login against a real tailnet is the named TODO verification row.

## Links

- Product: [PRD §5.22](../PRD.md), [PRD §2](../PRD.md) (host login as
  the access gate), [PRD §10](../PRD.md) (host update under review)
- Decisions: [ADR-0032 managed tailscaled](../decisions/0032-managed-tailscaled-remote-tab.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plans: [remote-tailscale](../plans/remote-tailscale.md)
  (master plan + contract),
  [remote-host-shell](../plans/remote-host-shell.md),
  [remote-server-login](../plans/remote-server-login.md),
  [ssh-hosts](../plans/ssh-hosts.md),
  [host-access](../plans/host-access.md),
  [update-and-version-switching](../plans/update-and-version-switching.md)
- Sibling contracts: [shell.md](shell.md), [terminal.md](terminal.md)

## Plan-converted requirements (2026-12-30)

Converted from `.agents/plans/remote-tailscale.md` (slices 1-6),
`.agents/plans/ssh-hosts.md` (slice 4),
`.agents/plans/remote-host-shell.md` and
`.agents/plans/remote-server-login.md`. Tailscale behaviour above
already covers slices 1-6; below is the contract residue. Where
ssh-hosts and anyone-ssh-and-invites conflict (server-account
`~/.ssh`, identity files as server paths, config import reading a
server file, ProxyCommand inheritance), [anyone.md](anyone.md) wins:
SSH identity belongs to the account.

### SSH hosts

- [x] SSH-first: every host-bound feature (Explorer, Source
  Control, Terminal, repos, Database, Document, Music, Video, ACP,
  search, watch) runs against the selected host. The machine
  Dockflow's server runs on is the built-in Local host and the
  default. Switching host is one select in the shell (`host-switcher`
  element, status bar by default, movable/hidable like every shell
  element); panels follow the selection with no per-panel host UI.
  Switching invalidates host-bound queries client-side.
- [x] Transport is system OpenSSH (`ssh`/`sftp`) driven by the
  server, no new dependency: `BatchMode=yes` (never hang on a
  prompt), `ConnectTimeout`, argv arrays only (no shell string
  interpolation of user input; remote commands are fixed templates
  with single-quoted, escaped path arguments). Per-account identity
  per [anyone.md](anyone.md).
- [x] Data model (Postgres, per account): `ssh_hosts` (id, user_id,
  name, hostname, username, port, identity_file, proxy_jump,
  default_path, ssh_alias, source manual|ssh-config, timestamps; no
  passwords/passphrases stored), `user_active_host` (user_id PK,
  host_id nullable, null = Local); internal tables hidden from the
  Database panel guard. Shared type `HostInfo` in
  `packages/client/src/lib/host-types.ts`.
- [x] `hosts.*` (host-access gated, auto-projected to MCP): `list`
  (Local first + activeId), `create`, `update`, `delete`,
  `importSshConfig` (account's own config text), `test` (BatchMode
  connect, uname/hostname/latency or error), `setActive`, `active`,
  `exec` (capped output, timeout), `listDir`/`readFile`/`writeFile`
  (base64, capped), `forwardStart`/`forwardStop`/`forwardList`
  (`ssh -N -L`, registry in server memory, binds 127.0.0.1 only).
  Server transport `packages/server/src/hosts/` one-function-per-file.
- [x] Routing: terminal WS runs `ssh -tt <target>` (cd
  default_path) on a remote active host; host-bound routers resolve
  `activeHost(userId)` and execute through `run-on-host`, Local keeps
  in-process fast paths. Files/git: remote root = host `defaultPath`
  or login home, paths root-relative, `.env*` and internal dirs
  refused, final symlinks refused on read/write, POSIX remotes.
  Repos: workspace folders under the host root + clones under
  `<root>/.dockflow/repos` with the remote's own git credentials (no
  token leaves this server); active repo is per account per host.
  Watch: 3s polling snapshot diff over ssh, same change shape as the
  local watcher. ACP: agent binary spawns on the selected host,
  session cwd = resolved remote root, fs/terminal route remotely
  with the same guards, provider keys stay in the remote login
  environment. Database: loopback Postgres/MySQL is the selected
  host's database through a reused `ssh -N -L` forward bound to
  127.0.0.1, driver cache keyed per host+forward; non-loopback
  connects directly; SQLite materialises to a local snapshot cache
  keyed by size+mtime, writes land in the snapshot. Document:
  binary bytes stream over ssh under the remote root. Music:
  `music.importFromHost` into the content-addressed store. Video:
  probe/open materialise once into `data/video-cache/remote` keyed
  by host+path+size+mtime. Binary transport is
  `packages/server/src/hosts/remote-source.ts`; DB forwarding is
  `packages/server/src/hosts/db-forward.ts`.
- [x] Host-access gate on every procedure including list (hostnames
  are infrastructure data). Remote paths are data, quoted; `.env`
  read refusal applies on remote reads too.

### Host-shell auth methods

- [x] Any SSH server, many per account, no hardcoded host. Auth per
  host: `agent` (system ssh-agent/config), `identity-file`,
  `keychain-key` (SSH private key + optional passphrase from a
  Keychain `key` item), `keychain-password` (system-login password
  from a Keychain `login` item). The host row stores only
  `auth_method` + `credential_item_id` (keychain item id, metadata),
  never a secret. The client unlocks the vault and sends the secret
  once per connect to `hosts.setCredential`; the server keeps it in
  memory only (15 min TTL, per user+host), materialises a 0600 temp
  key / SSH_ASKPASS helper per spawn and deletes it after. Terminal
  WS accepts `hostId` so each host gets its own shell without
  switching the active host.

### Remote server login (client logs in to any server)

A remote server is a whole Dockflow environment, distinct from an SSH
host a server can reach. The client owns the registry
(`packages/client/src/lib/remote-servers/`).

- [x] Registry model: `RemoteServerEntry { id, name, origin,
  authMethod, transport, ssh, color, icon }`;
  `authMethod: 'ssh-key' | 'system-login'`;
  `transport: 'direct' | 'ssh-forward' | 'tailscale'`. The registry
  starts empty; no server is built in, default, or hardcoded; a
  current deployment may be offered once as a removable prefilled
  entry, never as code. Origins carry no credentials; non-http(s)
  origins are refused. SSH targets refuse shell metacharacters and
  leading-dash values. No password/passphrase is stored anywhere;
  keys live in the OS keychain / SSH agent. Presentation (name,
  color, icon, order, visibility, default, test-before-switch) is
  adjustable through the normal customisation/settings system.
- [x] Endpoint plumbing: auth client (fetch-time origin rewrite),
  tRPC link, watch/LSP/terminal WebSockets, ACP SSE, chat transport
  and every relative `/api/*` call derive from the active entry
  (`active-endpoint.ts`); a switch bumps the endpoint epoch, runs
  teardown (LSP sockets close, session refetches), remounts the
  provider tree with a fresh query cache, and namespaces
  mirrors/caches `serverId:userId` (same-origin keeps legacy keys);
  `handshakeRemoteServer` probes `/api/health` credential-free before
  a switch, version optional until the server reports one.
- [x] SSH bootstrap runner: the Tauri shell spawns system OpenSSH
  (`apps/native/src/ssh_runner.rs`: `ssh_probe`, `ssh_tunnel_start`,
  `ssh_tunnel_stop`; argv re-validated natively, `-o` allowlist,
  stdin closed, no password/passphrase ever accepted). Client wiring
  (`connect-remote-server.ts` + `ssh-login/ssh-runner.ts`): probe
  `id -un` proves the system login, TOFU trust persists per server
  (fingerprint only; a changed key is a hard mismatch until
  forgotten out of band / server removed), the one accept-new retry
  runs only after that decision, then the `ssh -N -L` tunnel starts
  on a per-server derived local port so a switch proves the new
  server before the old tunnel is retired; a failed candidate tunnel
  is torn down and the old server stays live. Disconnect stops the
  tunnel. `needs-auth` shows its dialog at shell level with sign-in
  against that origin + recheck; the host-key prompt dialog is
  mounted there too. Web client: direct/tailscale origins only, no
  runner, honest `ssh-bootstrap-unavailable`; it never pretends to
  SSH from the browser.
- [x] Server config by env only
  (`packages/server/src/resolve-server-config.ts`, resolved once at
  startup, invalid/unsafe values fail fast): `HOST`/`PORT` bind
  (default loopback `127.0.0.1:3001`; legacy `API_HOST`/`API_PORT`
  honoured); `PUBLIC_URL` is the client-facing origin (legacy
  `BETTER_AUTH_URL`), Better Auth `baseURL` and `trustedOrigins`
  derive from it plus loopback and `TRUSTED_ORIGINS` extras;
  `BETTER_AUTH_SECRET` required (32+ random chars) in production or
  on a non-loopback bind, placeholders refuse startup; sign-up is
  `DOCKFLOW_SIGNUP=bootstrap` by default (first account only,
  optionally `DOCKFLOW_OWNER_EMAIL`), `closed` refuses all, `open`
  is legacy, enforced in the Better Auth user-create hook; a built
  client (`CLIENT_DIST`, default `dist`) is served same-origin with
  SPA fallback and `/api/*` never falls through to static files;
  `setup.status` returns only the account item to signed-out
  callers.
- [ ] Switcher UI completion: selection at startup and in the shell
  (ordinary shell element), add/edit/delete/test/import from
  `~/.ssh/config`, EN/CS/SK, empty-registry first-run state that
  asks for a server instead of assuming one; server-relative URLs
  inside tRPC payloads (e.g. artwork) and M3U export paths deriving
  from the active entry.
- [ ] Identity mapping: a verified system login (SSH proof or PAM)
  maps to the account + host access on that server; client-asserted
  usernames are never trusted; revocation and audit included. Until
  then sign-in is that server's own account login.
- [ ] System-login password prompts (OpenSSH/OS-owned only; the
  runner's closed stdin means key/agent auth is the working path),
  and live two-server proof: Tauri build/run on a desktop, two
  reachable Dockflow servers with SSH-key access, verified in the
  live client against two distinct servers, not headless checks
  alone.
- [ ] Host edit hardening: reject leading-dash / whitespace /
  control characters in hostname, username, alias and proxyJump in
  `validate-host-draft`, server zod and `ssh-args`, with regression
  tests; full host edit UI (identity/proxyJump) shared by
  HostSwitcher and RemotePanel. (Anyone SSH validation covers part
  of this; the shared edit UI is the remainder.)

### Tailscale residue

- [x] Engine choice: managed `tailscaled` + `tailscale` CLI
  (official static binaries from `pkgs.tailscale.com/stable/`,
  downloaded into `data/tailscale/bin/` on explicit user action;
  `DOCKFLOW_TAILSCALE_BIN` override, then managed, then PATH), one
  userspace-networking daemon per account (`--tun=userspace-networking`,
  own state dir and LocalAPI socket under `data/tailscale/<userId>/`,
  no root, no TUN, no system service). All control goes through the
  CLI against that socket. Go `tsnet` sidecar, system-only, and JS
  FFI over `libtailscale` are rejected alternatives; the tRPC
  contract is transport-agnostic.
- [ ] Live login/serve verification on a real tailnet (#212):
  connect this Dockflow, open it from another Tailscale device at
  the MagicDNS HTTPS URL, serve/funnel behaviour as stated in the
  panel.
