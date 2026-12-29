# Anyone audit — Dockflow for any owner, host and user

Dockflow is designed for anyone to self-host: any owner, on any
configured host, for any user. This note records where the product
already works that way and the remaining gaps, with current status.
Remaining work is tracked as individual PLAN BACKLOG rows
(per-user workspace data, per-user SSH, admin roles, invite flow,
ownership transfer, parameterised ops origin, locale/timezone).

## Anyone-shaped today

- **Assistant bridge is general.** Any owner can connect their own
  assistant agent: conversation kind `assistant`, display name from
  per-install config (`DOCKFLOW_ASSISTANT_NAME`, default
  "Assistant"), mailbox and owner email from `ASSISTANT_BRIDGE_*`
  env. Legacy identifiers remain functional during migration and
  are described as legacy wherever they appear: the
  `PERCY_BRIDGE_EMAIL` / `PERCY_BRIDGE_DIR` env names are accepted
  as fallbacks, and stored conversation rows with the legacy
  `'percy'` kind value are read as `assistant`.
- **Accounts and workspaces.** Registration is open, host access
  is off by default, and settings, layouts and notes are
  per-account. Account/workspace roles and workspace invites
  (hashed, single-use, expiring tokens; owner/admin issue, admin
  invites are member-only, never grant owner) are in place.
- **Per-user credentials.** GitHub tokens are encrypted per user,
  managed Tailscale is per account, OAuth providers are env-gated,
  and a secret-scan gate keeps credentials out of the repo.
- **Customisation has no person special cases.** The profile/theme
  system, settings schema and shell layout are general mechanisms
  usable by every profile and user.
- **First-run defaults follow the user.** i18n detects
  `navigator.languages` among the shipped locales (EN/CS/SK, with
  parity tests), review-author and SSH-username defaults are
  generic, and outbound user-agent strings identify the product
  (`Dockflow/0.1`) rather than an operator account.
- **Context bus** defaults to the Agent destination.

## Remaining gaps

| Area | Current state | Next step |
| --- | --- | --- |
| Per-user workspace data | DB rows are owner-scoped, but the workspace root is the server process working directory: file explorer, git, terminal, search and several `data/` stores are one shared tree for host-access accounts | Per-user workspace roots and data dirs (PLAN BACKLOG) |
| Host access | A boolean on the user, granted by the owner; no per-host or per-path grants and no per-user sandbox root | Capability grants instead of one boolean |
| Per-user SSH | SSH hosts read the server process's own `~/.ssh/config` and key, so hosts belong to the operator rather than each user | Per-user SSH identity and host lists (PLAN BACKLOG) |
| Owner and admin roles | The machine-owner rule is the configured owner email or the first registered user, and it also gates host-access administration, internal DB tables, settings and the MCP owner session; there is no separate admin role or ownership transfer | Explicit owner/admin/member roles, assigned rather than inferred, plus ownership transfer (PLAN BACKLOG) |
| Invite flow | Workspace invites exist; open anyone-invites are not approved — host login is the gate and the invite mechanism is to be rethought before it widens | Decide the invite mechanism (PLAN BACKLOG) |
| MCP identity | The MCP token acts as the owner account (single shared token) | Per-user MCP tokens |
| Parameterised ops | Some ops defaults still assume one install layout: absolute home-directory paths in ops defaults, a fixed dev origin (`http://127.0.0.1:5173`) for auth defaults and trusted origins, and a local gateway default for the model router | Generate ops units from `$HOME`/prefix at install time, derive the origin from setup, and discover server binaries via env/PATH/bundled tools with a setup check (PLAN BACKLOG) |
| Locale, region, timezone | Shipped locales are EN/CS/SK; some document defaults assume a fixed language/region, vendor components format with fixed locales in places, and there is no account timezone setting, so server-side formatting uses the host zone | Locale/region/timezone as account settings seeded from the browser, `Intl` formatting with the account locale everywhere (PLAN BACKLOG) |
| Examples and fixtures | Sample content and smoke fixtures use generic example values (`example-org/example-repo`, `host.example.ts.net`, `$HOME` forms) as they are touched; any remaining operator-flavoured fixture data is renamed on contact | Rename on touch; examples always read as examples |

## How this stays true

- New surfaces go through the general customisation, account and
  host-config mechanisms; a name, hostname, path, locale or device
  that only fits one install is a defect to generalise, not a
  default to ship.
- Example hostnames use `host.example.ts.net`, example accounts
  use `example-org/example-repo`, and paths are written relative
  to `$HOME` or the install prefix.
- Re-audit by searching shipped code, defaults, ops and fixtures
  for personal names, tailnet hostnames, absolute home paths and
  single-user assumptions, then classify each hit: functional
  legacy identifier (kept, labelled legacy), repository URL
  (kept), or gap (recorded above with its PLAN row).
