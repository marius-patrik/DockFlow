# GitHub without the gh CLI — plan <!-- req:github-without-gh-cli-0001 -->

Preserved contract detail (former plan: github-without-gh-cli.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:github-without-gh-cli-0002 -->

Status: plan; decided 2026-12-28 that GitHub sign-in supports all <!-- req:github-without-gh-cli-0003 -->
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

## Goal <!-- req:github-without-gh-cli-0004 -->

Dockflow (product, repo tooling, CI) must not require the `gh` binary <!-- req:github-without-gh-cli-0005 -->
installed or authenticated anywhere. GitHub access goes through the
REST/GraphQL API with a token Dockflow owns, or plain `git` with a
credential helper Dockflow controls. `gh` may remain an optional
convenience for a human on their own machine, never a dependency.

## Current dependency surfaces (next actions) <!-- req:github-without-gh-cli-0006 -->

Product API is clean: every GitHub panel procedure uses Octokit <!-- req:github-without-gh-cli-0007 -->
with the per-user token from `github_connections`, and all three
connection options (own OAuth public client_id, PAT, `gh` device
flow) are live. The `gh` device flow is a kept, supported option.
Remaining `gh` dependency is repo tooling and CI, to replace with
REST calls and a Dockflow-owned credential helper:

- Repo tooling scripts (`branch-hygiene.ts`, `branch-protection.ts`, <!-- req:github-without-gh-cli-0008 -->
  `ci-changes.ts`, `cleanup-branches.ts`, `dispatch.ts`,
  `efficiency.ts`, `github-push.ts`, `github-sync-branches.ts`,
  `land-queue.ts`, `pr-screenshots.ts` in `.dev/scripts/`): PR
  listing/merge, protection rules, changed-files queries and
  `gh auth setup-git` credential storage — thin wrappers over REST
  endpoints Octokit already covers.
- CI workflows (`.github/workflows/release.yml`, <!-- req:github-without-gh-cli-0009 -->
  `.github/workflows/up-to-date.yml`): release upload and compare
  calls — one REST call each with `GITHUB_TOKEN`.

Not dependencies: secret-scan token regex, smoke-test fixtures, <!-- req:github-without-gh-cli-0010 -->
`gh repo clone` shown as copyable text in
`packages/lib/src/github-code.ts`.

## Replacement design <!-- req:github-without-gh-cli-0011 -->

### Auth (decision needed — D1) <!-- req:github-without-gh-cli-0012 -->

The device flow itself is plain HTTPS and needs no binary: <!-- req:github-without-gh-cli-0013 -->
`POST /login/device/code` → user enters code → poll
`POST /login/oauth/access_token`. The only question is whose
`client_id`:

<!-- req:github-without-gh-cli-0014 -->

| Option | For | Against |
|---|---|---|
| **A. Register a Dockflow OAuth app** (recommended) | Legitimate, own rate limits/branding, device flow enabled on the app, works on any origin (no callback needed for device flow), GHES supported per-host | the maintainer creates the app once; client_id is public (device flow needs no secret), ships in config/env; anyone self-hosting registers their own or sets `GITHUB_CLIENT_ID` | <!-- req:github-without-gh-cli-0036 -->
| B. Reuse gh's client_id directly | Zero setup, identical scopes/UX to today | Impersonates another app; against GitHub ToS spirit, can be revoked/rate-limited, tokens attributed to "GitHub CLI" | <!-- req:github-without-gh-cli-0037 -->
| C. GitHub App | Fine-grained permissions, installation tokens | Per-repo installation UX, private key custody, user-to-server tokens expire/refresh; heavy for a personal forge panel | <!-- req:github-without-gh-cli-0038 -->
| D. PAT paste only | Trivial, no app | Bad UX, broad classic tokens, contradicts "login must just work" | <!-- req:github-without-gh-cli-0039 -->

Recommendation: **A**, with D kept as a fallback field (paste a token) <!-- req:github-without-gh-cli-0015 -->
for GHES/self-hosters without an app, and B explicitly rejected.
This revises the earlier "no OAuth app" rule: that rule existed
because gh made it unnecessary; removing gh makes a registered app
the honest mechanism. Needs the maintainer's explicit approval + app creation
(client_id only, no secret in chat/repo; device flow public client).

Implementation shape (same UX, no spawn): server-side flow state per <!-- req:github-without-gh-cli-0016 -->
user (device_code kept server-only, poll with interval/slow_down
handling, 15-min expiry), code+URL returned to client exactly as
today, token verified via `GET /user`, scopes from `x-oauth-scopes`,
stored encrypted in `github_connections` unchanged. Deletes:
child-process management, stdout parsing, per-user GH_CONFIG_DIR,
plaintext hosts.yml, GH_BIN plumbing in .dev/ops/systemd, gh-missing i18n.
GHES: device endpoints are host-relative, keep `github-enterprise`
helpers. Fail-closed: expired/denied/slow_down surface as states,
never a half-connected row.

### Scripts <!-- req:github-without-gh-cli-0017 -->

One shared `.dev/scripts/github-api.ts` (Octokit, already a dependency): <!-- req:github-without-gh-cli-0018 -->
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

### CI <!-- req:github-without-gh-cli-0019 -->

`up-to-date.yml`: `actions/github-script` or curl compare call. <!-- req:github-without-gh-cli-0020 -->
`release.yml`: `softprops/action-gh-release` (new dep — discuss) or
github-script REST calls (no new dep, recommended). `GITHUB_TOKEN`
permissions already scoped per workflow; verify contents:write only
where release upload needs it.

## Migration order (each step shippable, PR to dev) <!-- req:github-without-gh-cli-0021 -->

1. `.dev/scripts/github-api.ts` + token resolution + credential helper; <!-- req:github-without-gh-cli-0022 -->
   switch read-only scripts first (sync-branches list, ci-changes).
2. Write scripts: land-all, merge-queue, branch-hygiene, <!-- req:github-without-gh-cli-0023 -->
   cleanup-branches, github-push, branch-protection; delete
   Mac-mirror gh fallbacks after one verified land cycle.
3. CI workflows off gh (up-to-date, then release on next release). <!-- req:github-without-gh-cli-0024 -->
4. Auth device flow over HTTPS behind the same procedures/UI; <!-- req:github-without-gh-cli-0025 -->
   keep gh path one release as fallback, then delete spawn code,
   GH_BIN ops plumbing, i18n strings. Existing connections untouched
   (token format identical).
5. Gate: verify/ratchet fails if `gh` is spawned anywhere in <!-- req:github-without-gh-cli-0026 -->
   packages/client/src/.dev/scripts/.dev/ops/workflows (allowlist: docs, copyable clone text,
   secret-scan regex). Update AGENTS/PRD/ops README same change.

## Risks <!-- req:github-without-gh-cli-0027 -->

- OAuth app registration is maintainer-gated (D1); until then step 4 <!-- req:github-without-gh-cli-0028 -->
  cannot ship, steps 1–3 are independent.
- Token scope drift: app scopes must match today's set or panel <!-- req:github-without-gh-cli-0029 -->
  features silently lose access; assert scopes on connect, surface
  missing-scope state.
- Script token custody on VM/desktop: 0600 file or env injected by <!-- req:github-without-gh-cli-0030 -->
  ops; never committed, secret-scan already covers ghp_ patterns.
- Land/hygiene automation is load-bearing daily; switch behind the <!-- req:github-without-gh-cli-0031 -->
  existing scripts' interfaces, one script per PR, batch-land proof
  before deleting fallbacks.

## Decisions for the maintainer <!-- req:github-without-gh-cli-0032 -->

- D1: Register Dockflow OAuth app (device flow) — approve + create, <!-- req:github-without-gh-cli-0033 -->
  or pick B/C/D above.
- D2: Tooling token source: env-only vs `~/.config/dockflow` file. <!-- req:github-without-gh-cli-0034 -->
- D3: CI release step: github-script (no new dep) vs <!-- req:github-without-gh-cli-0035 -->
  softprops/action-gh-release.
