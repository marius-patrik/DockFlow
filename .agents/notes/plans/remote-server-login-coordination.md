# Remote server login × remote host-shell — coordination

Status: coordination decision, 2026-12-28. Requirement (Patrik): the
client logs in to any remote environment, wherever the server runs,
via the actual system login or an SSH key; multiple servers; no
hardcoded server.

## Evidence

- `agent/annie-remote-server-login` `6cd5ab33` (PR #23, merged to
  `dev` 2026-12-28T00:07:38Z, branch deleted): client registry model
  only. 7 added files, +379/-0: this plan's sibling
  `remote-server-login.md`, `src/lib/remote-servers/` (types,
  normalisation, endpoint derivation, SSH login target),
  `tests/unit/remote-servers.test.ts`. Empty registry by default,
  no behaviour change, no server code, no credentials stored.
- `agent/remote-host-shell` `acee02f7` (Percy, parent `ebd8889e`,
  no PR): 1 commit, 17 files, +253/-11. Server-side SSH-out slice:
  `ssh_hosts.auth_method` + `credential_item_id` (additive schema),
  `HostAuthMethod` (`agent` | `identity-file` | `keychain-key` |
  `keychain-password`), `hosts.setCredential/clearCredential/
  credentialStatus`, in-memory credential session (15 min TTL,
  per user+host, 0600 temp key / `SSH_ASKPASS` helper),
  per-host terminal `hostId`, Remote panel auth + keychain picker
  + Shell button, EN/CS/SK strings, plan + changelog + what's-new.
- File overlap between the two branches: **zero**. Semantic overlap
  is real (below). `dev` has since moved through the land-batch
  union merges, which touched the RHS branch's hot files
  (`.agents/notes/CHANGELOG-AGENTS.md`, `src/db/schema.ts`,
  `src/i18n/{index,cs,sk}.ts`, `src/lib/help/whats-new.ts`);
  its core host files (`src/lib/host-types.ts`,
  `src/server/hosts.ts`, `src/server/hosts/*`,
  `src/panels/RemotePanel.tsx`, `src/panels/TerminalPanel.tsx`)
  are untouched on `dev` since before the branch point, so a rebase
  conflicts only in the hot files, resolved by union.

## Canonical distinction

- **Remote server** = a whole Dockflow environment. The client owns
  the registry (`src/lib/remote-servers/`), selects one, and every
  endpoint (auth, tRPC, health, terminal/watch WebSockets) derives
  from its origin. Login is that machine's system login / SSH key.
- **SSH host** = an execution target a Dockflow server can reach
  (`ssh_hosts`, `HostInfo`, `HostSwitcher`, Remote panel). The
  server SSHes out; the shell runs on that host.
- Both surfaces exist and compose: pick a remote server first, then
  that server's SSH hosts inside it. UI copy, i18n namespaces
  (`remoteServers.*` vs `hosts.*`) and type names
  (`RemoteServerAuthMethod` vs `HostAuthMethod`) stay distinct.

## Credential rule

For remote-server login, passwords and passphrases live only in the
OS prompt / SSH agent / OS keychain on the client; the registry
stores none, and no secret is sent to a Dockflow server. The
keychain key/password mode in `acee02f7` sends the unlocked vault
secret to the server (`hosts.setCredential`, in-memory 15 min) —
that is a different trust model from the zero-knowledge vault and
from the rule above, so it lands only on an explicit Patrik
decision naming that exception. Default path: land the RHS slice
with `agent` + `identity-file` + per-host shell first; hold
`keychain-key` / `keychain-password` behind that decision.

## Decision

1. PR #23 stays landed as slice 1; nothing folds into it.
2. `agent/remote-host-shell` is **not** the remote-server login and
   is not superseded by it: it rebases onto current `dev` and lands
   as its own SSH-out host-shell PR, renamed in title/copy so the
   two surfaces never read as one feature.
3. Before that PR merges, its slice fixes: terminal `hostId` as a
   per-terminal launch parameter (never sticky `sessionStorage`
   state applying to every later terminal); an unknown/unowned
   `hostId` fails visibly instead of silently falling back to the
   effective host; host-key trust is a fingerprint confirmation
   (TOFU) instead of silent `StrictHostKeyChecking=accept-new`;
   `runOnHost` spawns with the terminal env allowlist, never
   `process.env`; credential procedures verify ownership and that
   `kind` matches the host's `authMethod`/`credentialItemId`;
   temp credential material is cleaned up on process exit and on
   failed upgrade as well as socket close; TTL is an adjustable
   setting; CS/SK strings are real translations; the additive
   schema change ships with its `db:push`/migration step named in
   the PR. Leading-dash/whitespace/control-character validation
   for hostname, username, alias and proxyJump (remote-server
   login slice 6) lands before or with it, with regression tests.
4. Remote-server login slices 2–5 proceed in parallel under the
   scopes below; identity mapping (verified system login → account
   + host access, uid-bound execution) lands last.

## Exclusive scopes

| Surface | Owner | Files |
|---|---|---|
| Registry, picker, session, endpoint plumbing | Annie | `src/lib/remote-servers/**`, auth client, tRPC link, app startup/switcher shell element, settings + `remoteServers.*` i18n, terminal/watch endpoint derivation |
| SSH transport + auth (client bootstrap, server SSH-out) | Percy | Tauri/companion OpenSSH bootstrap + tunnel, `src/server/hosts/**`, `src/server/hosts.ts`, `src/lib/host-types.ts`, Remote panel hosts section, `hosts.*` i18n |
| Server config + identity mapping | Percy (server), Annie (contract tests) | `src/server/auth.ts`, `src/server/host-access.ts`, server config/env, PAM/SSH-proof verification, account/host-access mapping, audit + revocation |
| uid-bound execution | Percy (server), Annie (contract tests) | terminal + `runOnHost` spawn identity: a verified system login executes as that uid; the server process user is only the explicit local-host case |
| Schema | Percy | `src/db/schema.ts` `ssh_hosts` columns + migration step |
| Shared hot files | whoever lands second rebases | `src/i18n/{index,cs,sk}.ts`, `src/lib/help/whats-new.ts`, `.agents/notes/CHANGELOG-AGENTS.md`, `.agents/PLAN.md` |

`src/panels/TerminalPanel.tsx` is split by concern, never edited by
both at once: Annie owns endpoint derivation, Percy owns the
per-terminal `hostId` launch parameter; the second change rebases
on the first.

## Landing order

1. This coordination note (docs only).
2. In parallel: Annie slice 2 endpoint plumbing; Percy RHS rebase
   + fixes above as its own PR (agent/identity-file path).
3. Annie slice 3 server switcher UI on slice 2.
4. Percy slice 4 SSH bootstrap (Tauri/companion) against the frozen
   registry/endpoint contract; web client keeps direct/tailscale
   origins and logs in on that server.
5. Keychain-secret-to-server mode only if Patrik names the
   exception; otherwise the vault secret stays client-side and
   keychain items serve the client bootstrap.
6. Slice 5 identity mapping + uid-bound execution, last, with
   revocation/audit; verified in Patrik's live client against two
   distinct servers before it counts as fixed.
