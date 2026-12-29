# GitHub without the gh CLI — plan

Status: plan; decided 2026-12-28 that GitHub sign-in supports all
options (own OAuth public client_id, PAT, gh device flow), and all
three are live. The own OAuth app option runs the device flow over
plain HTTPS with only the install's public client_id
(`DOCKFLOW_GITHUB_OAUTH_CLIENT_ID`, falling back to
`GITHUB_CLIENT_ID`; `DOCKFLOW_GITHUB_OAUTH=off` disables it,
`DOCKFLOW_GITHUB_OAUTH_HOSTNAME` binds it to its registered host,
`DOCKFLOW_GITHUB_OAUTH_SCOPES` replaces the scopes; status reports
`oauthConfigured`/`oauthEnabled`/`oauthHostname`, and the connect
dialog shows registration guidance until a client_id is configured
on the host — registering the app and setting that variable is the
host operator's step, no secret involved). The `gh` device flow is
a kept, supported option — host-configurable
(`DOCKFLOW_GITHUB_DEVICE_FLOW`, `GH_BIN`, `GITHUB_DEVICE_SCOPES`,
`GITHUB_DEFAULT_HOSTNAME`) with status reporting
`deviceFlowEnabled` — alongside the live PAT option. Removing `gh`
from repo tooling/CI remains the rest of this plan.

## Goal

Dockflow (product, repo tooling, CI) must not require the `gh` binary
installed or authenticated anywhere. GitHub access goes through the
REST/GraphQL API with a token Dockflow owns, or plain `git` with a
credential helper Dockflow controls. `gh` may remain an optional
convenience for a human on their own machine, never a dependency.

## Audit: where gh is load-bearing today (2026-12-28, dev)

Product API is already clean: every Forge/GitHub panel procedure uses
Octokit (`octokit` ^5, `packages/server/src/github/github-client.ts`) with the
per-user token from `github_connections`. No `gh` in panel code paths.
Three dependency surfaces remain:

### 1. Product auth — the big one

`packages/server/src/github-auth.ts` spawns `gh auth login --web` (GH_BIN env,
default `/usr/bin/gh`, wired through `.dev/ops/defaults.sh`,
`.dev/ops/ensure-stack.sh`, `.dev/ops/systemd/dockflow-api.service`) with a
per-user `GH_CONFIG_DIR`, parses the device code from stdout, polls via
the gh process, reads the token back with `gh auth token`, disconnects
with `gh auth logout`. This exists because it needs no OAuth app:
gh's own OAuth client id gives a device flow that works on
127.0.0.1/tailnet origins with no callback URL. Scopes requested:
repo, read:org, gist, workflow, read:user, user:email, project.
i18n strings tell the user to install gh when the binary is missing.

### 2. Repo tooling scripts

- `.dev/scripts/land-all.ts`, `.dev/scripts/merge-queue.ts`: `gh pr create/merge`
  (+ Mac-mirror fallback over SSH using the Mac's gh auth).
- `.dev/scripts/branch-hygiene.ts`: `gh pr merge --auto`, PR listing.
- `.dev/scripts/github-sync-branches.ts`: `gh pr list`, `gh auth setup-git`.
- `.dev/scripts/github-push.ts`, `.dev/scripts/cleanup-branches.ts`:
  `gh auth setup-git`, `gh repo edit`, Mac-mirror gh fallback.
- `.dev/scripts/branch-protection.ts`: `gh api` for protection rules.
- `.dev/scripts/ci-changes.ts`: gh invocation for changed-files/CI queries.

All of these are thin wrappers over REST endpoints Octokit already
covers; the only real service gh provides here is credential storage
(`gh auth setup-git` installs itself as git credential helper).

### 3. CI workflows

- `.github/workflows/release.yml`: `gh release view/upload/edit/create`.
- `.github/workflows/up-to-date.yml`: `gh api .../compare`.
- Runner images preinstall gh, so this never breaks, but it is still a
  dependency on an external CLI's flags/output formats; both are
  one REST call each (`softprops/action-gh-release` or plain
  `curl`/`actions/github-script` with `GITHUB_TOKEN`).

Not dependencies: secret-scan token regex, smoke-test fixtures,
`gh repo clone` shown as copyable text in `packages/client/src/lib/github-code.ts`
(keep as user-facing suggestion, or switch to plain `git clone`).

## Replacement design

### Auth (decision needed — D1)

The device flow itself is plain HTTPS and needs no binary:
`POST /login/device/code` → user enters code → poll
`POST /login/oauth/access_token`. The only question is whose
`client_id`:

| Option | For | Against |
|---|---|---|
| **A. Register a Dockflow OAuth app** (recommended) | Legitimate, own rate limits/branding, device flow enabled on the app, works on any origin (no callback needed for device flow), GHES supported per-host | the maintainer creates the app once; client_id is public (device flow needs no secret), ships in config/env; anyone self-hosting registers their own or sets `GITHUB_CLIENT_ID` |
| B. Reuse gh's client_id directly | Zero setup, identical scopes/UX to today | Impersonates another app; against GitHub ToS spirit, can be revoked/rate-limited, tokens attributed to "GitHub CLI" |
| C. GitHub App | Fine-grained permissions, installation tokens | Per-repo installation UX, private key custody, user-to-server tokens expire/refresh; heavy for a personal forge panel |
| D. PAT paste only | Trivial, no app | Bad UX, broad classic tokens, contradicts "login must just work" |

Recommendation: **A**, with D kept as a fallback field (paste a token)
for GHES/self-hosters without an app, and B explicitly rejected.
This revises the earlier "no OAuth app" rule: that rule existed
because gh made it unnecessary; removing gh makes a registered app
the honest mechanism. Needs the maintainer's explicit approval + app creation
(client_id only, no secret in chat/repo; device flow public client).

Implementation shape (same UX, no spawn): server-side flow state per
user (device_code kept server-only, poll with interval/slow_down
handling, 15-min expiry), code+URL returned to client exactly as
today, token verified via `GET /user`, scopes from `x-oauth-scopes`,
stored encrypted in `github_connections` unchanged. Deletes:
child-process management, stdout parsing, per-user GH_CONFIG_DIR,
plaintext hosts.yml, GH_BIN plumbing in .dev/ops/systemd, gh-missing i18n.
GHES: device endpoints are host-relative, keep `github-enterprise`
helpers. Fail-closed: expired/denied/slow_down surface as states,
never a half-connected row.

### Scripts

One shared `.dev/scripts/github-api.ts` (Octokit, already a dependency):
token resolution order `GH_TOKEN`/`GITHUB_TOKEN` env → Dockflow
connection token is product data, not tooling, so tooling uses env or
a token file under `~/.config/dockflow/` (0600), never the DB.
Replace per script: PR create/merge/list, repo edit, protection API,
compare, release ops. Git push credential: `git credential` helper
script shipped in repo (`.dev/scripts/git-credential-dockflow.ts`) reading
the same token source, replacing `gh auth setup-git`; HTTPS remote
with `x-access-token`. Mac-mirror fallbacks deleted once VM/desktop
token path is verified — no SSH-to-Mac for GitHub operations.
Rate-limit/secondary-limit handling via Octokit throttling plugin
(already bundled with `octokit`).

### CI

`up-to-date.yml`: `actions/github-script` or curl compare call.
`release.yml`: `softprops/action-gh-release` (new dep — discuss) or
github-script REST calls (no new dep, recommended). `GITHUB_TOKEN`
permissions already scoped per workflow; verify contents:write only
where release upload needs it.

## Migration order (each step shippable, PR to dev)

1. `.dev/scripts/github-api.ts` + token resolution + credential helper;
   switch read-only scripts first (sync-branches list, ci-changes).
2. Write scripts: land-all, merge-queue, branch-hygiene,
   cleanup-branches, github-push, branch-protection; delete
   Mac-mirror gh fallbacks after one verified land cycle.
3. CI workflows off gh (up-to-date, then release on next release).
4. Auth device flow over HTTPS behind the same procedures/UI;
   keep gh path one release as fallback, then delete spawn code,
   GH_BIN ops plumbing, i18n strings. Existing connections untouched
   (token format identical).
5. Gate: verify/ratchet fails if `gh` is spawned anywhere in
   packages/client/src/.dev/scripts/.dev/ops/workflows (allowlist: docs, copyable clone text,
   secret-scan regex). Update AGENTS/PRD/ops README same change.

## Risks

- OAuth app registration is maintainer-gated (D1); until then step 4
  cannot ship, steps 1–3 are independent.
- Token scope drift: app scopes must match today's set or panel
  features silently lose access; assert scopes on connect, surface
  missing-scope state.
- Script token custody on VM/desktop: 0600 file or env injected by
  ops; never committed, secret-scan already covers ghp_ patterns.
- Land/hygiene automation is load-bearing daily; switch behind the
  existing scripts' interfaces, one script per PR, batch-land proof
  before deleting fallbacks.

## Decisions for the maintainer

- D1: Register Dockflow OAuth app (device flow) — approve + create,
  or pick B/C/D above.
- D2: Tooling token source: env-only vs `~/.config/dockflow` file.
- D3: CI release step: github-script (no new dep) vs
  softprops/action-gh-release.
