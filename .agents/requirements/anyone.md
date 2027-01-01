# Anyone requirements <!-- req:anyone-0001 -->

Dockflow is for anyone: no person, machine, account, host, locale, or <!-- req:anyone-0002 -->
profile is special-cased in product code, defaults, ops, or fixtures.
Remaining work is tracked as individual PLAN rows (issue #275).
Host login is the gate; invite links also admit sign-up + join
workspace (PLAN row 92). Per-user SSH identity and the invite flow
below are the converted contract from
`.agents/requirements/anyone-ssh-and-invites.md` (rows 25 + 61; issues
#1092, #1093); signed share links stay deferred.

- Workspace invite links (`packages/server/src/workspaces.ts`, <!-- req:anyone-0003 -->
  `workspace-invites.ts`, `invite-signup-grant.ts`): owner/admin issue
  single-use, expiring, hashed-at-rest tokens (admin invites
  member-only, never owner, optional bound email), revocable while
  pending; the public preview shows what a link admits, and
  `claimInviteForSignup` records a short-lived single-use grant that
  admits registration past closed/bootstrap sign-up and joins the
  workspace on account creation — host access is never granted by an
  invite. The public `workspaces.invitePreview { token }` (the token
  is the credential) returns the workspace name/slug, the invited
  role, the bound email if any, the expiry, and the inviter display
  name, and the exact rejection reason when the invite is unusable
  (expired, revoked, already accepted, bound to a different email,
  workspace deleted), so the sign-in/sign-up surface and the accept
  dialog show what the invite is before anyone commits.
  `workspaces.claimInviteForSignup { token, email }` (public)
  validates the invite is usable for that email and records a
  short-lived in-memory signup grant (email + token hash, 10
  minutes, single-use); `decideSignupAllowed` gains `hasInviteGrant`
  — a valid grant admits registration in `closed` sign-up mode and
  in `bootstrap` after the owner exists, unchanged without one — and
  the Better Auth user-create hooks check the grant before creation
  and accept the invite atomically after it (claim token, insert
  membership at the invited role, audit). The invite link is
  `<origin>/?invite=<token>`, built client-side from the one-time
  token in the create response; on load the client keeps the token
  in session storage, shows the preview on the auth surface, claims
  the signup grant before registering, accepts after sign-in when
  the account already exists, strips the token from the URL
  immediately (`history.replaceState`), and removes it from session
  storage after acceptance. The client surface is Preferences →
  Workspaces (all signed-in accounts): own workspaces, create
  workspace, members, create invite (email optional, role within
  the inviter's ceiling, expiry days), copy invite link once,
  pending invites with revoke, accept an invite by pasted
  link/token — the server enforces every rule and the surface
  mirrors the ceilings so no offered control only fails. Expiry and
  role are per-invite inputs within server ceilings; sign-up mode
  stays the deployment's `DOCKFLOW_SIGNUP`. Claim paths fail closed: a live signup grant is
  first-claim-wins (a different invite cannot overwrite it; the same
  invite may refresh it), the accept claim re-checks
  expiry/revoked/accepted atomically, creating or accepting an
  invite into a deleted workspace refuses (accept rolls the claim
  back, so the token is not burned), and a transient sign-up accept
  failure restores the consumed grant at its original expiry.

- Per-user workspace roots and data directories <!-- req:anyone-0004 -->
  (`packages/server/src/user-workspace-data.ts`: configurable
  `DOCKFLOW_USER_WORKSPACE_DIR`, `<base>/<sha256(userId)[:32]>/{files,
  data,cache}` at 0700, `workspaces.myData`), with capability grants
  per host/path (`host_capability_grants`, `admin.grantCapability` /
  `revokeCapability`, `workspaces.checkPathAccess`,
  `requireHostCapability`); the legacy host-access boolean resolves as
  a full-host grant.
- Per-user SSH identity and hosts; SSH configuration and keys belong <!-- req:anyone-0005 -->
  to the account, not the server process: each account owns
  `<data>/home/.ssh/{config,known_hosts,keys/}` (0700) under its
  workspace data root, every ssh spawn uses that config/known_hosts
  with `HOME` at the account home and no inherited server agent,
  identity files resolve inside the account SSH home only
  (symlink-resolved; a symlinked config/known_hosts/keys leaf
  refuses), config import takes the account's own config text and
  the config is re-validated at spawn: directives that would act on
  the server (command execution, server-file includes, provider
  loading, server-environment sending, server port binds, X11
  forwarding, server-credential auth) and paths outside the account
  tree are refused by name and line, spawn environment is an
  allowlist with no server secrets or agent, and host
  alias/hostname/username/proxy-jump values never parse as ssh
  options,
  and keys are generated/listed/deleted per account with private
  material never returned (`hosts.sshConfig`/`setSshConfig`/
  `sshKeys`/`generateSshKey`/`deleteSshKey`,
  `packages/server/src/hosts/user-ssh-dir.ts`).
- Explicit owner/admin/member roles, assigned deliberately by the <!-- req:anyone-0006 -->
  owner (`admin.setRole`, Preferences → Host access; admins see roles
  read-only), with atomic ownership transfer
  (`admin.transferOwnership` for the account,
  `workspaces.transferOwnership` to an existing member; previous
  owner becomes admin, exactly one owner afterwards, invites never
  grant owner); the bootstrap owner's first assignment persists their
  stored role so the fallback stops. Host access is granted
  explicitly by someone else: admins manage other accounts' access,
  never their own or the owner's. First registration alone grants no
  standing privilege beyond initial setup (new accounts are members
  without host access, and role/host-access fields are not
  client-settable at sign-up).
- Parameterised ops origin and install paths: generated units derive <!-- req:anyone-0007 -->
  home (`DOCKFLOW_HOME`/`$HOME`), bun/gh tool discovery (PATH), egress
  proxy (empty = direct) and public origin (`DOCKFLOW_PUBLIC_URL`
  rendered as `PUBLIC_URL`) from the deployment
  (`.dev/ops/defaults.sh`), with `.dev/ops/ensure-stack.sh --check`
  naming anything missing or invalid.
- Locale, region, and timezone as account settings seeded from the <!-- req:anyone-0008 -->
  browser (`general.language` + `general.region` + `general.timeZone`,
  seeded on first run by `seedAccountLocaleSettings`); formatting uses
  the resolved account locale through `Intl` everywhere — the client
  registry in `lib/date-time/account-locale.ts` feeds every date/number
  surface, and server exports resolve the same settings per account
  (`packages/server/src/account-locale.ts`).
- Generic sample and fixture data: examples name no operator, <!-- req:anyone-0009 -->
  machine, account, or home directory.
- A configurable assistant bridge (name, avatar, transport per <!-- req:anyone-0010 -->
  deployment or per user) with no named-agent special case in schema,
  API, UI, settings, or environment.
