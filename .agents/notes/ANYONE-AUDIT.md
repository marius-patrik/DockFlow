# Anyone audit — where Dockflow is not designed for anyone

> **Status (2026-12-29): dated audit snapshot, not the current queue.** Assistant-bridge generalisation, account/workspace roles and workspace invites have landed since; remaining anyone work is PLAN BACKLOG (per-user workspace data/SSH, admin roles, ownership transfer, parameterised ops origin, locale/timezone). Anyone invites are **not approved** — host login is the gate, invite mechanism to be rethought. Counts/findings below describe 2026-12-27 `dev` unless marked fixed.

2026-12-27 23:10, Patrik: audit places the app is not designed for
anyone (hardcoded Patrik/Percy/Mac/tailnet/account/host/paths,
single-user assumptions, owner-only, locale/timezone defaults).
Method: grep counts over `src ops profiles scripts settings.json
package.json` on `dev` (7246ede9), then manual classification.
Docs/history mentions are not findings; shipped code, defaults,
ops and fixtures are.

## Counts (code, not docs)

| Term | Files | Hits |
| --- | ---: | ---: |
| Percy | 35 | 219 |
| Patrik | 27 | 59 |
| `/home/hatch` | 13 | 21 |
| `127.0.0.1:5173` | 8 | 11 |
| lptop / patrik-mac | 5 | 18 |
| marius | 4 | 7 |
| Bratislava | 2 | 5 |
| tailnet hostname | 0 | 0 |

## P0 — product identity: Percy is a hardcoded person

The assistant is not "the user's agent", it is literally Percy:

- Conversation kind `'percy'` in DB schema, tRPC router
  (`percyRouter`, `client.percy.*`), context-bus destination kind,
  chat UI (pinned conversation, composer destination, empty state,
  toasts, placeholders), i18n keys, settings descriptions.
- `src/server/percy.ts`: file-mailbox bridge to one named agent;
  `PERCY_BRIDGE_EMAIL` / `PERCY_BRIDGE_DIR` env; default mailbox
  path derived from this repo's location in a Muse workspace.
- Owner rule `isPercyOwner` = env email **or first registered
  user**, and that one rule also gates: host-access administration
  (`admin.ts`), internal DB tables, settings, MCP owner session.
  So "machine owner", "first account" and "Percy's human" are the
  same concept everywhere — a second deployment's first registrant
  silently becomes owner; there is no admin role, invite flow, or
  transfer.
- Context-bus default destination was Percy (fixed in this slice:
  now Agent).

Fix direction (PLAN BACKLOG): generalise to a configurable
assistant bridge (name/avatar/transport per deployment or per
user), conversation kind `assistant`, env `ASSISTANT_BRIDGE_*`
with legacy aliases during migration, and a real `role`
(owner/admin/member) separate from the bridge. The parallel
"remove Percy special case" slice owns the rename; this audit is
the inventory it should be checked against.

## P0 — single shared machine/workspace for every account

- Workspace root is `process.cwd()` in 33 server files; file
  explorer, git, terminal, search, downloads, image/music/video
  data dirs (`data/…` under cwd) are one shared tree. Per-user
  isolation exists for DB rows (156 server files scope by userId)
  but not for the filesystem: any host-access account sees the
  same home, repos and `data/`; non-host accounts still share
  several `data/` stores.
- Host access is a boolean on the user, granted by the one owner;
  no per-host/per-path grants, no sandbox root per user.
- SSH hosts read the server process's own `~/.ssh/config` and key;
  "hosts" are the operator's machines, not each user's.
- MCP token acts as the owner account (single shared token).

Fix direction: per-user workspace roots + data dirs, capability
grants instead of one boolean, per-user SSH identity, per-user
MCP tokens. Large; queue as its own programme.

## P1 — operator's machine baked into ops and defaults

- `.dev/ops/systemd/*.service`, `.dev/ops/ensure-stack.sh`: absolute
  `/home/hatch/workspace/projects/dockflow`, HOME, tool paths.
- `.dev/ops/tunnel.sh`: reverse tunnel to SSH alias `patrik-mac`,
  fixed port 5173. This is Patrik's dev rig, shipped as product
  ops. (No tailnet hostname in code — good; it lives in env/docs.)
- Server binary lookup falls back to `/home/hatch/workspace/tools`
  (`document-tools.ts`, `cad-kernel.ts`, ngspice) — another
  install silently misses pandoc/typst/OCCT unless env is set.
- Auth defaults: `BETTER_AUTH_URL` and trusted origins default to
  `http://127.0.0.1:5173` (+3001); OAuth callbacks assume that
  origin. Fine for local dev, wrong-by-default for any deployment;
  no setup-time origin detection/warning.
- LiteLLM gateway default `127.0.0.1:4000`, model list in
  `.dev/ops/litellm/config.yaml` is one operator's providers/keys.
- GitHub/Google scopes request broad service access
  (repo/workflow, Drive/Calendar/Gmail read) for every user at
  sign-in — product decision, but it is Patrik's "use the APIs"
  requirement applied to anyone.

Fix direction: parameterise ops (install script generates units
from `$HOME`/prefix), tunnel as an example not a service, binary
discovery via env/PATH/bundled tools with a setup check, origin
from request/setup wizard.

## P1 — locale, timezone, regional defaults

- i18n initialised `lng: 'en'` with no browser detection and only
  EN/CS/SK shipped (fixed in this slice: detect
  `navigator.languages` among shipped locales). Language choice
  persistence/settings exist, but first run ignored the user.
- Document defaults: dictation `en-GB`, run language `en-GB`,
  date locale derived only from cs/sk/en.
- Sample/fixture content assumes the operator: review author
  default `Patrik` (fixed: empty), SSH username placeholder
  `patrik` (fixed: `username`), image-metadata probe author/
  copyright/contact `Patrik / patrik@example.eu / Bratislava`,
  merge-field example city Bratislava, mermaid sample actor
  Patrik, MusicBrainz-style user-agent pointing at
  `github.com/marius-patrik` (fixed: plain `Dockflow/0.1`).
- Vendor Hairline components hardcode `en-US`/`en-GB` formatting
  in places (exempt vendor dir, but visible if reused as product
  UI); amount-field defaults USD/en-US.
- No timezone setting: everything uses browser/server local time
  implicitly; server-side formatting (exports, schedules) uses
  the host's zone, not the user's.

Fix direction: locale/region/timezone as account settings seeded
from browser, Intl everywhere with the account locale, generic
sample data.

## P2 — fixtures and tests name the operator

Smoke scripts use `marius-patrik/dockflow`, `patrik-mac`,
`/home/hatch/.ssh/...` as fixture data. Harmless functionally,
but they leak the operator's setup into a public repo and make
examples read as personal. Rename to `example-org/example-repo`,
`my-mac`, `$HOME` forms when touched.

## What is already anyone-shaped

- Registration open, host access off by default, per-account
  settings/layouts/notes, encrypted per-user GitHub token,
  per-account managed Tailscale, profile/theme system with no
  per-person branches, EN/CS/SK i18n with parity tests, env-gated
  OAuth providers, secret-scan gate. The bones are multi-user;
  the identity, filesystem and ops layers are not.

## Fixed in this slice

- Context-bus default destination Percy → Agent.
- Review author default `Patrik` → empty (both call sites).
- SSH username placeholder `patrik` → `username`.
- Music metadata user-agent personal GitHub URL → `Dockflow/0.1`.
- i18n first-run language detection from `navigator.languages`.

Remaining items are tracked as individual PLAN BACKLOG rows.
