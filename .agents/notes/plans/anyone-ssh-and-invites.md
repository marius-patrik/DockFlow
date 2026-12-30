# Anyone: per-user SSH access + invite flow — plan & contract

Status: implementing (PLAN rows 25 + 61, issue #275). Requirements:
`.agents/notes/requirements/anyone.md`. Host transport contract:
`.agents/notes/plans/ssh-hosts.md`. Signed share links stay deferred
(DECISIONS); host login is the gate, invite links work as well.

## Measured starting point (dev 1af0fe307)

- SSH host registry is per account (`ssh_hosts.user_id`), credentials
  are per user+host in-memory sessions, but the transport still uses
  the server process identity: `sshArgs` passes `-F ~/.ssh/config` of
  the server account for every user, `hosts.importSshConfig` reads the
  server account's config file, `identityFile` is an arbitrary server
  path (any host-access account can point it at the server's own keys),
  spawns inherit the server's `SSH_AUTH_SOCK`, and `known_hosts` is the
  server account's shared file.
- Workspace invites exist server-side (`workspace_invites`: hashed
  single-use expiring tokens, owner/admin issue, admin invites
  member-only, never owner; `workspaces.createInvite/listInvites/
  revokeInvite/acceptInvite` with audit+outbox) but have no client
  surface at all, no invite link, no preview, and cannot get a new
  account past closed/bootstrap sign-up — the sign-up refusal says
  "ask the server owner for an invite" while no invite can admit
  anyone who does not already have an account.

## Row 25 contract: SSH identity belongs to the account

- Per-account SSH home under the account's workspace data root
  (`userWorkspaceRoot(userId).data/home/.ssh/`, mode 0700): `config`
  (0600), `known_hosts`, `keys/` (0700); ssh spawns run with `HOME`
  at the account home so `~/…` in the account config resolves
  inside the account tree. Configurable base stays
  `DOCKFLOW_USER_WORKSPACE_DIR`; no new env, no schema change.
- `HostInfo` carries `ownerId` (null for Local); every SSH host row
  already knows its owner, so all existing spawn sites (terminal,
  files/git, ACP, LSP, port forwards, remote source/watch) become
  per-user through `sshArgs` with no per-site identity logic.
- `sshArgs` for an SSH host: `-F <owner ssh dir>/config` (created
  empty on first use), `-o UserKnownHostsFile=<owner>/known_hosts`,
  `-o GlobalKnownHostsFile=/dev/null`, plus the existing BatchMode /
  ConnectTimeout / accept-new defaults. The server account's
  `~/.ssh` is never read for another account's connection.
- Spawn environment is an allowlist (`sshSpawnEnv`: PATH/locale/
  proxy only, never server secrets) and strips
  `SSH_AUTH_SOCK`/`SSH_AGENT_PID` at every ssh spawn site, so the
  server agent is never offered. A user who wants an agent sets
  `IdentityAgent` to a socket inside their own account home.
- The account config describes reaching the account's hosts; it
  never acts on the server. Validation on write and again at spawn
  (`validateSshConfigText`, first-value safety `-o` options in
  `sshArgs`) refuses directives that execute/load/bind/send on the
  server (`ProxyCommand`, `LocalCommand`, `KnownHostsCommand`,
  `Match exec`, PKCS11/security-key providers, `SendEnv`, config
  port forwards, X11 forwarding, GSSAPI/hostbased auth, `Include`)
  and clamps config paths (`IdentityFile`, `CertificateFile`,
  `IdentityAgent`, `ControlPath`, known-hosts files) inside the
  account tree, symlink-resolved. `ProxyJump` stays — an SSH hop,
  not a server command. Host alias/hostname/username/proxy-jump
  values are validated so they never parse as ssh options.
- `identityFile` resolves inside the owner's `keys/` directory only
  (bare name or path within it). Create/update reject anything that
  escapes with a named error; `sshArgs` throws the same error for a
  legacy row instead of silently using a server path. Existing rows
  pointing at server keys stop working until the key is generated in
  the account's SSH home or supplied via Keychain — that is the
  anyone rule applied, stated in the error.
- `hosts.importSshConfig` takes the account's own config text
  (`{ configText }`, capped), stores it as the account's `config`,
  and upserts host rows from it. It never reads a server file.
  `Include` directives are refused (they would pull server files
  into the account config); the error names the line.
- New host-gated procedures: `hosts.sshConfig` / `hosts.setSshConfig`
  (read/write own config), `hosts.sshKeys` (names + public keys
  only), `hosts.generateSshKey { name }` (ed25519 via system
  `ssh-keygen`, private key stays in `keys/` at 0600, returns the
  public key to install on the remote), `hosts.deleteSshKey { name }`.
  Private key material is never returned by any procedure.
- Client: the HostSwitcher manage surface gains an SSH identity
  section (own config editor + import, key list/generate/copy
  public key/delete); RemotePanel import uses the same paste flow.

## Row 61 contract: invite flow, host login is the gate

- Build on `workspace_invites`; no second token mechanism, no schema
  change, no signed share links.
- `workspaces.invitePreview { token }` (public, token is the
  credential): workspace name/slug, role, bound email if any, expiry,
  inviter display name, and the exact rejection reason when unusable.
  Lets the sign-in/sign-up surface and the accept dialog show what
  the invite is before anyone commits.
- Sign-up admission: `workspaces.claimInviteForSignup { token, email }`
  (public) validates the invite is usable for that email and records
  a short-lived in-memory signup grant (email + token hash, 10 min,
  single-use; same in-memory precedent as host credential sessions
  and port forwards). `decideSignupAllowed` gains `hasInviteGrant`:
  a valid grant admits registration in `closed` mode and in
  `bootstrap` after the owner exists; without one, behaviour is
  unchanged. The Better Auth user-create hooks check the grant
  before creation and, after creation, accept the invite atomically
  (claim token, insert membership at the invited role, audit) so the
  new account lands inside the workspace. Invite never grants owner
  or host access; host access stays an explicit owner/admin grant.
- Invite link: `<origin>/?invite=<token>`, built client-side from
  the one-time token in the create response. On load the client
  keeps the token in session storage, shows the preview on the
  auth surface, claims the signup grant before registering, and
  accepts after sign-in when the account already exists. The token
  leaves the URL immediately (`history.replaceState`) and session
  storage after acceptance.
- Client: Preferences → Workspaces (all signed-in accounts): own
  workspaces, create workspace, members, create invite (email
  optional, role within the inviter's ceiling, expiry days), copy
  invite link once, pending invites with revoke, accept an invite
  by pasted link/token. Server enforces every rule; the surface
  mirrors ceilings so no offered control only fails.
- Everything configurable through general mechanisms: expiry and
  role are per-invite inputs within server ceilings; sign-up mode
  stays the deployment's `DOCKFLOW_SIGNUP`; no person/profile cases.

## Verification

- Unit: per-user ssh dir paths/modes, identity clamp accept/reject,
  `sshArgs` per-owner argv (config/known_hosts/identity), spawn env
  stripping, config Include refusal, invite preview/grant decisions,
  `decideSignupAllowed` with/without grant, invite link parse/build.
- Targeted existing suites: workspace-invites, host credential
  session, settings surface partition.
- Preflight + typecheck on changed packages; screenshots of the
  Workspaces preferences view and HostSwitcher SSH identity section
  against the slot dev server with a test account.
