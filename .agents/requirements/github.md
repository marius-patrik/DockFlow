# GitHub — Full Client Parity Checklist <!-- req:github-0001 -->

## Implemented requirements <!-- req:github-0002 -->

Status: partial (PRD §5.4), parity 172/176 in the requirements <!-- req:github-0003 -->
checklist; the remaining boxes are the open gaps. Panel id `github` in the
`PANEL_IDS` registry (`packages/client/src/lib/layout/panel-ids.ts`).

### Purpose and scope <!-- req:github-0004 -->

Repository is a full in-app GitHub client: every accessible repo and <!-- req:github-0005 -->
the surfaces around it — code, issues, pull requests, Actions,
releases, security, Projects, Insights, Packages, wiki, discussions,
gists, orgs/teams, notifications, global search, and Explore — read
and written inside the tab. Local git work belongs to Source Control.

### User-visible behaviour <!-- req:github-0006 -->

- Repo list with full pagination, search, sort, and filter; repo <!-- req:github-0007 -->
  detail with README, files, branches, commits, issues, pull
  requests, Actions, and releases.
- Issue/PR view, comment, create, close/reopen, merge, review <!-- req:github-0008 -->
  submission, and pending reviews; revert/cherry-pick through real
  git; Codespaces and Copilot settings; EN/CS/SK throughout.
- Links open in-app; "Open in browser tab" is an explicit context <!-- req:github-0009 -->
  action targeting Dockflow's Browser tab.
- The repo selector offers clone-and-open or open-in-Repository for <!-- req:github-0010 -->
  uncloned repos, and the active repo drives this panel's selection.

### API, data, and persistence <!-- req:github-0011 -->

- Server procedures: the `integrations` tRPC namespace (GitHub <!-- req:github-0012 -->
  procedure groups) plus `githubAuth` and `repos`; Octokit runs
  server-side. Every procedure projects as an MCP tool.
- Connection state persists per account in `github_connections` <!-- req:github-0013 -->
  (including which option obtained the token); tokens are
  AES-256-GCM encrypted at rest, with per-user `gh` configuration
  for the device-flow option. Last route and panel state persist per account in
  localStorage and Postgres.

### Configuration <!-- req:github-0014 -->

Connection options, all live: the install's own OAuth app (public <!-- req:github-0015 -->
client_id device flow over HTTPS, no secret; host-configurable
client_id, enable/disable, registered-host binding and scopes), the
`gh` CLI device flow (including GitHub Enterprise hostname;
host-configurable enable/disable, binary, extra scopes and default
hostname — see auth.md), and a personal access token (PRD §7). Interface language follows `general.language`.

### Invariants and security <!-- req:github-0016 -->

- Tokens stay server-side, encrypted at rest, and reach git through <!-- req:github-0017 -->
  askpass environment — outside argv, URLs, and config files.
- Enterprise hostnames validate server-side, with loopback and <!-- req:github-0018 -->
  private literals refused.
- Destructive operations carry typed or explicit confirmation in the <!-- req:github-0019 -->
  UI and two-step confirmation as MCP tools.

### Verification <!-- req:github-0020 -->

`.dev/scripts/github-smoke.ts`, `.dev/scripts/repo-selector-smoke.ts`, <!-- req:github-0021 -->
`.dev/scripts/client-smoke.ts`, and `bun run verify`; parity boxes flip
only with end-to-end verification.

### Links <!-- req:github-0022 -->

- [PRD §5.4](../PRD.md) · [GitHub requirements](github.md) <!-- req:github-0023 -->
- Plans: [GitHub client](../plans/github-client.md), <!-- req:github-0024 -->
  [repo selector](../requirements/repo-selector.md),
  [Codespaces/Copilot](../plans/github-codespaces-copilot.md)
- Decisions: [0018 gh device flow](../decisions/0018-github-gh-device-flow.md), <!-- req:github-0025 -->
  [0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [0022 parity checklists](../decisions/0022-parity-checklists.md)

## Parity checklist <!-- req:github-0026 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:github-0027 -->

> **Parity = every box below checked + verified.** Each item works <!-- req:github-0028 -->
> end-to-end in the live client, in-app. Nothing opens an external website
> by default; "Open in browser tab" is an explicit context-menu choice that
> targets Dockflow's own Browser tab.
>
> Contract: `.agents/plans/github-client.md`. Flip boxes in the same change
> that lands + verifies the item, with verification method/date.
> All processing is server-side (Octokit + device-flow token); the client
> is frontend only.

## 1. Account / connection <!-- req:github-0029 -->

- [x] Connect via `gh` device flow (own OAuth client_id and PAT are also supported sign-in options; see ADR-0018 amendment) — verified 2026-12-27 <!-- req:github-0030 -->
- [x] Disconnect (local token removal) <!-- req:github-0031 -->
- [x] Viewer identity (login, avatar) in panel + status bar <!-- req:github-0032 -->
- [x] Viewer profile page (bio, company, location, links, pinned repos) — slice 4 <!-- req:github-0033 -->
- [x] Contribution graph / activity feed — slice 4 <!-- req:github-0034 -->
- [x] Followers / following lists, follow/unfollow — slice 4 <!-- req:github-0035 -->
- [x] Starred repositories list — slice 4 <!-- req:github-0036 -->
- [x] Watching / subscriptions list, watch/unwatch repo — slice 4 <!-- req:github-0037 -->
- [x] Sponsors: sponsoring list, sponsor button state — slice 10 (sponsoring with tier/privacy, sponsors list, own listing live/not-set-up) <!-- req:github-0038 -->
- [x] SSH keys, GPG keys management — slice 10 (auth + signing SSH keys add/delete with key-shape validation; GPG add/delete, capabilities, verified emails) <!-- req:github-0039 -->
- [ ] Personal access tokens (list/create/revoke where API allows) — no user-token API exists; `githubPersonalAccessTokens` verifies the connection and returns the honest refusal state (apiAvailable/canList/canCreate/canRevoke false, no token material) with the connected host's classic + fine-grained token pages (github.com/GHES aware), and the PAT creation link validates the hostname fail-closed; listing/create/revoke remain web-only, account-UI section pending its EN/CS/SK strings; also: no user-token API exists; annotated in account UI slice 10; connecting a classic PAT scope-checks the `x-oauth-scopes` identity header against the canonical Dockflow scope set (wider granted scopes satisfy narrower requirements) and refuses under-scoped tokens naming the missing scopes before anything is stored, while fine-grained tokens are accepted as unverifiable (permissions stay GitHub-enforced); also: no user-token API exists; annotated in account UI slice 10; connecting a PAT reads GitHub's `github-authentication-token-expiration` header — an already-expired token is refused naming the date with nothing stored, a live expiration returns as `tokenExpiresAt` (expiring-soon window 14 days in the pure assessment), an absent header is no-expiry and an unparseable one is unknown, never no-expiry <!-- req:github-0040 -->
- [ ] Sessions / security log — no user-token API exists; account UI links to the connected host's sessions + security-log pages via the `githubSessions` procedure (github.com/GHES aware); listing/revoke remain web-only; IETF special-use TLDs (`.test`/`.example`/`.invalid`/`.local`/`.onion`/`.alt`) are refused as GHES hosts so the handoff never links to a name that cannot be the connected host, while private-use naming (`.internal`) stays allowed; also: no user-token API exists; account UI links to the connected host's sessions + security-log pages via the `githubSessions` procedure (github.com/GHES aware); listing/revoke remain web-only; handoff fail-closed (`githubSessionsHandoff`: no connection or hostless stored connection refused by name, never silently defaulted to github.com; provider=github.com, stored=its validated host, listing/revoke typed web-only); also: no user-token API exists; account UI links to the connected host's sessions + security-log pages via the `githubSessions` procedure (github.com/GHES aware; `resolveGithubSessionsLinks` fail-closed: provider token links github.com, stored connection links its normalised host, neither/invalid host refuses instead of defaulting to github.com); listing/revoke remain web-only; also: no user-token API exists; account UI links to the connected host's sessions + security-log pages via the `githubSessions` procedure (github.com/GHES aware); listing/revoke remain web-only; the handoff re-verifies the connection on mount/focus/reconnect and is never cached across unmount, so links never point at a host disconnected or replaced elsewhere <!-- req:github-0041 -->
- [x] Email addresses management — slice 10 (list/add/delete, primary + verified badges, primary-email privacy toggle) <!-- req:github-0042 -->
- [x] Blocked users — slice 10 (list, block by username, unblock) <!-- req:github-0043 -->
- [x] Rate-limit status display (remaining, reset) — slice 4 <!-- req:github-0044 -->
- [x] GitHub Enterprise hostname setting — slice 25 (connect dialog hostname field, per-account `hostname` column on the connection, `gh auth login --hostname`, identity via `https://HOST/api/v3/user`, Octokit baseUrl `https://HOST/api/v3`, clone/wiki/import/commit-op URLs follow the host, loopback/private literal hosts refused; slice 41 enterprise deep-link routing: connected-host web/API/gist URLs route in-app from markdown, paste and omnibar, canonical copy/browser/permalink/raw/clone URLs follow the host, other-host URLs never route in-app; provider-token connections remain github.com) <!-- req:github-0045 -->

## 2. Repository list / discovery <!-- req:github-0046 -->

- [x] **All** accessible repos (pagination; owner+collaborator+org) — slice 1 <!-- req:github-0047 -->
- [x] Search by name/description/language/topic — slice 1 <!-- req:github-0048 -->
- [x] Sort: updated/pushed/name/stars/forks/open issues — slice 1 <!-- req:github-0049 -->
- [x] Filter: visibility, fork, archived, owner/org — slice 1 <!-- req:github-0050 -->
- [x] Rich rows: description, language, stars, forks, issues, private/fork/archived badges — slice 1 <!-- req:github-0051 -->
- [x] Create repository (name, description, visibility, init options, template, .gitignore/license) — slice 4 <!-- req:github-0052 -->
- [x] Import repository — slice 23 (Source Imports API retired: server mirror-clones the public HTTPS source with SSRF/DNS guard, mirror-pushes all refs into a new repo, source credentials via askpass env, default branch restored; host-access gated) <!-- req:github-0053 -->
- [x] Fork repository (into account/org, branch selection) — slice 4 <!-- req:github-0054 -->
- [x] Star/unstar from list and detail — slice 4 <!-- req:github-0055 -->
- [ ] Pin/unpin repositories — slice 23 shows pinned/pinnable/remaining on the profile; PLAN row 89: `githubPinnedItemsPlan` validates the desired set against live GraphQL state (viewer-can-change, max six, pinned-or-pinnable ids, public only) and returns the exact pin/unpin diff, ordered resulting set and prepared profile handoff on the connected host (github.com/GHES); pinnable items page past the first 100 by cursor, secret gists (`isPublic: false`) refuse as private, duplicate/null nodes dedupe, remaining clamps to the six-slot cap, and a missing profile fails closed by name — GitHub GraphQL has no pin mutation, so changing pins stays web-only and no fake mutation is claimed (annotated in UI) <!-- req:github-0056 -->
- [x] Transfer repository — slice 7 (Settings → Danger zone) <!-- req:github-0057 -->
- [x] Archive/unarchive, delete repository (typed confirmation) — slice 7 <!-- req:github-0058 -->
- [x] Rename, change visibility, default branch setting — slice 7 <!-- req:github-0059 -->
- [x] Topics edit — slice 4 <!-- req:github-0060 -->
- [x] Social preview image — slice 23 shows + downloads the current OpenGraph preview in the repo-home sidebar; PLAN row 91: GraphQL `openGraphImageUrl`/`usesCustomOpenGraphImage` canonical custom-vs-generated state, magic-byte format sniff + documented-limit validation (PNG/JPG/GIF under 1 MB, ≥640x320, 1280x640 recommended) and prepared web-settings upload handoff — GitHub has no REST/GraphQL upload API, so no fake upload is claimed (annotated in UI) <!-- req:github-0061 -->
- [x] Explore/trending, marketplace, topics browse — slice 23 (Explore route + nav/toolbar: trending approximation stated plainly — created-in-window ranked by stars, no trending API — featured topics, topics search/browse into repository search, Marketplace Actions/apps categories via topic search, no Marketplace API; /explore, /trending, /topics, /marketplace URLs route in-app) <!-- req:github-0062 -->

## 3. Repository home / code browsing <!-- req:github-0063 -->

- [x] Overview: description, homepage, topics, license, counts, default branch — slice 1 <!-- req:github-0064 -->
- [x] README rendered markdown (relative links/images resolved) — slice 1 (links route in-app/browser tab) <!-- req:github-0065 -->
- [x] File tree browsing at any ref/path — slice 1 <!-- req:github-0066 -->
- [x] File view (text rendering, size, download) — slice 1 <!-- req:github-0067 -->
- [x] Syntax highlighting in file view (Monaco read-only) — slice 8 (lazy Monaco, language by path) <!-- req:github-0068 -->
- [x] Line numbers, line permalinks, blame view — slice 8 (blame ranges via GraphQL; permalink copy) <!-- req:github-0069 -->
- [x] Raw view, copy raw, copy permalink — slice 8 (+ raw URL copy) <!-- req:github-0070 -->
- [x] Edit file in-app (commit dialog), create file, delete file, rename/move — slice 8 <!-- req:github-0071 -->
- [x] Upload files (drag-drop, commit) — slice 8 (picker + drop, 8 MiB/file cap) <!-- req:github-0072 -->
- [x] Image/media preview, CSV/TSV table preview, PDF preview, notebook (.ipynb) preview — slice 8 <!-- req:github-0073 -->
- [x] GeoJSON/3D (STL) preview — slice 18 (GeoJSON map projection with feature/geometry/bounds/properties readout; binary + ASCII STL shaded isometric preview via capped preview-bytes procedure) <!-- req:github-0074 -->
- [x] Code search within repo (and global code search) — slice 8 (repo-scoped UI; server supports global) <!-- req:github-0075 -->
- [x] Symbol navigation / definitions (where API provides) — slice 18 (in-file declaration extraction across TS/JS/Python/Go/Rust/Java-style syntax, symbol bar jumps Monaco to the definition line; GitHub exposes no symbol API, so extraction is local over the fetched file) <!-- req:github-0076 -->
- [x] Latest commit banner, contributors, languages bar, releases/packages sidebar — slice 8 sidebar; packages tab slice 13 <!-- req:github-0077 -->
- [x] About sidebar edit, environments, deployments list — deployments list slice 8; slice 18 About editor (description/website/topics in one save) + environments list with protection rules in the repo-home sidebar <!-- req:github-0078 -->
- [x] Clone URLs (HTTPS/SSH/CLI) with copy; open in local Git tab (clone to workspace) — clone URLs+copy slice 8; clone into workspace slice 17 (toolbar + context action, activates the clone) <!-- req:github-0079 -->
- [x] Download ZIP/tarball of ref — slice 8 (32 MiB cap) <!-- req:github-0080 -->
- [x] Insights: pulse, contributors, traffic, commits, code frequency, dependency graph, network, forks — slice 13 Insights tab (pulse, contributors, commit activity, code frequency, participation, punch card, traffic views/clones/top paths/referrers, fork network; dependency graph slice 12; 202-computing + push-access sections degrade independently) <!-- req:github-0081 -->
- [x] Community standards checklist, licence detection — slice 8 (health % + checklist; licence slice 1) <!-- req:github-0082 -->

## 4. Branches / tags / commits <!-- req:github-0083 -->

- [x] Branch list (protected flag, head sha) — slice 1 <!-- req:github-0084 -->
- [x] Create/delete branch, rename branch — slice 5 <!-- req:github-0085 -->
- [x] Branch protection rules view/edit — slice 5 <!-- req:github-0086 -->
- [x] Compare branches/commits (ahead/behind, diff) — slice 5 <!-- req:github-0087 -->
- [x] Commit list for ref/path (paged) — slice 1 <!-- req:github-0088 -->
- [x] Commit detail (message, author/committer, parents, diff, checks, comments) — slice 5 <!-- req:github-0089 -->
- [x] Commit comments create/reply, reactions — slice 5 <!-- req:github-0090 -->
- [x] Verified signature badges — slice 5 <!-- req:github-0091 -->
- [x] Tags list, create/delete tag — slice 5 <!-- req:github-0092 -->
- [x] Revert commit (creates PR), cherry-pick guidance — slice 24 (commit dialog target-branch picker; server partial-clones, runs real `git revert`/`git cherry-pick -x` with `-m 1` for merge commits, pushes a branch and opens the PR in-app; conflicts abort with the conflicting files named and create nothing; local-command guidance for both operations in the dialog; host-access gated, askpass token) <!-- req:github-0093 -->

## 5. Issues <!-- req:github-0094 -->

- [x] Issue list (paged, state filter, labels, assignees, comment counts) — slice 1 <!-- req:github-0095 -->
- [x] Issue filters: label/assignee/author/mentioned/milestone/search syntax — slice 14 (filter bar compiles structured + raw syntax to search API, total + query shown) <!-- req:github-0096 -->
- [x] Issue detail: body + comments rendered markdown — slice 1 <!-- req:github-0097 -->
- [x] Create issue (title/body) — slice 1 <!-- req:github-0098 -->
- [x] Issue templates / forms support — slice 14 (.github/ISSUE_TEMPLATE markdown + YAML forms with fields/required/dropdown/checkboxes, config.yml blank-issues + contact links, labels/assignees applied, GitHub-style ### body rendering) <!-- req:github-0099 -->
- [x] Comment on issue — slice 1 <!-- req:github-0100 -->
- [x] Edit/delete own comments, edit issue title/body — slice 6; slice 47 minimize/hide comments with reason (spam/abuse/off-topic/outdated/duplicate/resolved) + unhide across issue/PR, inline review and discussion comments/replies, minimized state via GraphQL Minimizable, collapsed rendering with peek <!-- req:github-0101 -->
- [x] Close/reopen issue — slice 1 <!-- req:github-0102 -->
- [x] Close as completed/not planned, reopen reasons — slice 6 <!-- req:github-0103 -->
- [x] Labels: apply/remove, create/edit/delete labels — slice 6 <!-- req:github-0104 -->
- [x] Assignees: assign/unassign (incl. Copilot) — assign/unassign slice 6; slice 20 Copilot via suggestedActors + addAssigneesToAssignable (Assign Copilot button where the repo offers it; assigning on an issue starts a coding-agent session) <!-- req:github-0105 -->
- [x] Milestones: assign, create/edit/close, progress — slice 6 <!-- req:github-0106 -->
- [x] Projects: add to project, field values — slice 11 (add issue/PR by repo+number in project view, inline field editors) <!-- req:github-0107 -->
- [x] Issue types, sub-issues, dependencies (blocked by/blocking) — dependencies slice 6; slice 16 sub-issues (parent link, list + progress, add existing by #n/owner/repo#n/URL, create, remove) and issue types (organisation-defined list, set/clear via GraphQL; user repos answer no types) <!-- req:github-0108 -->
- [x] Pin/unpin issue, lock/unlock conversation, transfer issue — pin/lock slice 6; transfer slice 16 (target owner/repo, navigates to the transferred issue in-app) <!-- req:github-0109 -->
- [x] Reactions on issue/comments — slice 6 <!-- req:github-0110 -->
- [x] Timeline events (labelled, referenced, cross-referenced, renamed…) — slice 6 <!-- req:github-0111 -->
- [x] Linked PRs / development branch creation — slice 16 (Development section: linked PRs from timeline cross-references/connected events with state, linked branches, create linked branch from the default branch with `issue-<n>-<slug>` prefill) <!-- req:github-0112 -->
- [ ] Convert issue to discussion — slice 16 recreate flow (category picker, attribution + original-thread link, cross-link comment, close as not planned); PLAN row 91: fail-closed preflight refuses pull requests, locked issues, disabled Discussions and foreign category ids before creating anything, and the result states preserved vs not-preserved (author/comments/reactions); GitHub exposes no convert API, so native conversion remains <!-- req:github-0113 -->
- [x] Saved replies — slice 16 (insert/save-draft/delete in the comment composer; stored locally per browser, GitHub has no saved-replies API) <!-- req:github-0114 -->

## 6. Pull requests <!-- req:github-0115 -->

- [x] PR list (paged, state filter, draft, head/base) — slice 1 <!-- req:github-0116 -->
- [x] PR filters: author/assignee/reviewer/label/search syntax — slice 14 (plus milestone + draft filter, same search path) <!-- req:github-0117 -->
- [x] PR detail: body + comments — slice 1 <!-- req:github-0118 -->
- [x] Create PR (title/body/head/base/draft) — slice 1 <!-- req:github-0119 -->
- [x] PR templates — slice 14 (root/docs/.github pull_request_template.md + PULL_REQUEST_TEMPLATE directory, picker in create dialog) <!-- req:github-0120 -->
- [x] Comment on PR — slice 1 <!-- req:github-0121 -->
- [x] Edit PR title/body, close/reopen, convert to draft / ready for review — slice 6 <!-- req:github-0122 -->
- [x] Changed files list with patches — slice 1 <!-- req:github-0123 -->
- [x] Full diff view (split/unified, whitespace toggle, file tree, viewed checkboxes) — slice 20 (pure diff engine packages/client/src/lib/github-diff.ts, file tree + filter, viewed state synced via markFileAsViewed/viewerViewedState, collapse on viewed, progress) <!-- req:github-0124 -->
- [x] Inline review comments (create via pending review/reply) — slice 2; slice 43 thread resolution state (GraphQL reviewThreads: resolved/outdated badges, resolve/unresolve) and suggested changes (insert template in the inline composer, preview, apply as a commit on the PR head branch — server re-derives the suggestion from the comment and refuses when the head has moved); slice 46 comment edit/delete on own comments (viewer-gated, edited marker) + 8-reaction bar with add/remove <!-- req:github-0125 -->
- [x] Reviews list (state, author) — slice 1 <!-- req:github-0126 -->
- [x] Submit review: comment/approve/request changes, pending review batching — slice 2 <!-- req:github-0127 -->
- [x] Request reviewers (users/teams), re-request — slice 2; slice 43 Request Copilot review button (REST bot reviewer login) <!-- req:github-0128 -->
- [x] Checks list for head sha (status/conclusion) — slice 1 <!-- req:github-0129 -->
- [x] Check detail: annotations, output, re-run — slice 15 (expandable check rows: output title/summary/text, annotations with level counts, re-request check + Actions workflow/failed-jobs re-run) <!-- req:github-0130 -->
- [x] Mergeability, conflicts guidance, update branch (merge/rebase) — slice 15 (merge-state guidance card with behind-by count, update-branch via API with expected head sha; conflicts explain local merge/rebase resolution, which the API cannot do) <!-- req:github-0131 -->
- [x] Merge: merge commit/squash/rebase, commit message edit — slice 1 <!-- req:github-0132 -->
- [x] Auto-merge enable/disable, merge queue — slice 15 (GraphQL enable/disable auto-merge with method choice, enqueue/dequeue merge queue with position/state readout) <!-- req:github-0133 -->
- [x] Delete head branch after merge, restore branch — slice 6 <!-- req:github-0134 -->
- [x] Labels/assignees/milestone/projects on PR — labels/assignees/milestone slice 6; projects via project view slice 11 + slice 20 PR-detail project picker (linked projects, add/remove item) <!-- req:github-0135 -->
- [x] Linked issues (closing keywords), timeline events — timeline slice 6; linked closing issues slice 15 (GraphQL closingIssuesReferences, body keyword parse fallback, in-app navigation) <!-- req:github-0136 -->
- [x] Reactions, lock conversation — slice 6 <!-- req:github-0137 -->
- [x] CODEOWNERS display, required reviewers state — slice 15 (CODEOWNERS from .github/root/docs matched against changed files, last rule wins; required approvals + code-owner review state from branch protection, awaiting reviewers/teams) <!-- req:github-0138 -->

## 7. Actions / CI <!-- req:github-0139 -->

- [x] Workflow runs list (status/conclusion/branch/event/actor) — slice 1 <!-- req:github-0140 -->
- [x] Run detail: jobs + steps with status/duration — slice 1 <!-- req:github-0141 -->
- [x] Job logs view/download, log search, annotations — slice 3 <!-- req:github-0142 -->
- [x] Re-run all/failed jobs, cancel run, delete run — slice 3 <!-- req:github-0143 -->
- [x] Workflow list, enable/disable workflow — slice 3 <!-- req:github-0144 -->
- [x] Manual dispatch (workflow_dispatch inputs) — slice 3 <!-- req:github-0145 -->
- [x] Artifacts list/download/delete — slice 3 <!-- req:github-0146 -->
- [x] Caches list/delete, usage — slice 3 <!-- req:github-0147 -->
- [x] Runners (self-hosted) list/status — slice 3 <!-- req:github-0148 -->
- [x] Secrets & variables (repo/env/org): list/create/update/delete — slice 7 (sealed-box encryption server-side) <!-- req:github-0149 -->
- [x] Environments + protection rules, deployment approvals — slice 7 (approve/reject in Actions run detail) <!-- req:github-0150 -->
- [x] Workflow file view/edit, starter workflows — slice 19 (YAML view/edit dialog with live name/triggers/jobs summary + shape validation, commit to default branch; 10 starter workflows by category + blank, existing filenames marked) <!-- req:github-0151 -->
- [x] Usage/billing minutes — slice 19 (last 10/30/50 completed runs: job minutes + billable minutes per job rounded up with Linux 1x/Windows 2x/macOS 10x multipliers, per-OS breakdown, public-repo free note; aggregated server-side from job timestamps as the run-timing endpoint is closing down) <!-- req:github-0152 -->

## 8. Releases / packages <!-- req:github-0153 -->

- [x] Release list (tag, name, draft/prerelease, assets) — slice 1 <!-- req:github-0154 -->
- [x] Release detail rendered notes, asset download — slice 3 <!-- req:github-0155 -->
- [x] Create/edit/delete release, generate notes, draft publish — slice 3 <!-- req:github-0156 -->
- [x] Compare tags from release — slice 19 (compare against previous release by default or any other release tag: commits, ahead/behind, files changed with +/- totals) <!-- req:github-0157 -->
- [x] Packages list (container/npm/etc.), versions, delete — slice 13 Packages tab (owner packages across container/npm/maven/nuget/rubygems/docker, this-repository filter, type/search, versions active/deleted, delete/restore package + version with confirmation) <!-- req:github-0158 -->

## 9. Notifications <!-- req:github-0159 -->

- [x] Notification list (unread/participating filters, reason, subject) — slice 1 <!-- req:github-0160 -->
- [x] Click routes in-app to issue/PR/repo — slice 1 <!-- req:github-0161 -->
- [x] Mark thread read, mark all read — slice 1 <!-- req:github-0162 -->
- [x] Mark done, save, unsubscribe thread — slice 9 (done/unsubscribe API; save is local, no GitHub endpoint) <!-- req:github-0163 -->
- [x] Notification settings (watching, participating, custom) — slice 9 (per-repo watch level watching/participating/ignored) <!-- req:github-0164 -->
- [x] Unread badge in shell (pinned app/status bar), polling/refresh — slice 9 (pinned-app badge + notifications button, 60s poll) <!-- req:github-0165 -->
- [x] Group by repo/date, search notifications — slice 9 <!-- req:github-0166 -->

## 10. Search <!-- req:github-0167 -->

- [x] Repository + issue/PR search (search API) — slice 1 (server; omnibar) <!-- req:github-0168 -->
- [x] Global search UI with type tabs (code/repos/issues/PRs/users/orgs/commits/discussions) — slice 9 <!-- req:github-0169 -->
- [x] Search syntax help, qualifiers, saved searches — slice 9 (saved searches local) <!-- req:github-0170 -->
- [x] Code search results with path/repo context, jump to file/line — slice 9 path/repo/fragments; slice 18 jump to line (search fragment resolved to a line in the file view, Monaco reveals + selects it; blob #L anchors route with the line too) <!-- req:github-0171 -->

## 11. Gists <!-- req:github-0172 -->

- [x] Gist list (own/starred), search — slice 2 <!-- req:github-0173 -->
- [x] Gist detail (files rendered, comments) — slice 2 <!-- req:github-0174 -->
- [x] Create/edit/delete gist, public/secret, star/fork gist — slice 2 <!-- req:github-0175 -->
- [x] Gist revisions, embed copy — slice 2 <!-- req:github-0176 -->

## 12. Organisations / teams <!-- req:github-0177 -->

- [x] Org list, org profile (repos, people, teams) — slice 2 <!-- req:github-0178 -->
- [x] Members, invitations, roles — slice 2 <!-- req:github-0179 -->
- [x] Teams: list/create/edit, members, repo permissions, nested teams — slice 2 <!-- req:github-0180 -->
- [x] Outside collaborators — slice 2 <!-- req:github-0181 -->
- [x] Org settings: profile, privileges, Actions, secrets, audit log — slice 21 (Settings tab on the organisation page: profile editor, 15 member-privilege fields from the pure catalogue, Actions enabled/allowed/SHA-pinning + allowed-action patterns + workflow-token defaults, org secrets/variables with visibility via the slice-7 scoped procedures, audit log with actor/action filters; owner-only sections degrade to role notes) <!-- req:github-0182 -->
- [x] SAML/SSO state display — slice 21 (GraphQL samlIdentityProvider + externalIdentities count, SSO URL/issuer/digest/signature shown; GitHub has no SAML write API for user tokens, stated in the UI) <!-- req:github-0183 -->

## 13. Projects <!-- req:github-0184 -->

- [x] Project list (user/org/repo), project detail (board/table/roadmap views) — slice 11 (viewer/owner/repo scopes, search + state filter, layouts rendered from the project's own views incl. group-by) <!-- req:github-0185 -->
- [x] Create/edit/delete project, fields, views, workflows — slice 11 (create/copy/close/public/delete, field create/rename/delete incl. single-select options + iterations, status updates, repo link/unlink; views + workflows are read-only in GitHub's GraphQL API — listed with layout/filter/grouping, workflow delete works, view/workflow creation has no API) <!-- req:github-0186 -->
- [x] Add/remove items (issues/PRs/drafts), edit field values, archive items — slice 11 (add by repo+number, draft create + convert to issue, text/number/date/single-select/iteration editors + clear, archive/unarchive/remove, archived toggle, item filter, progress) <!-- req:github-0187 -->

## 14. Discussions / wiki <!-- req:github-0188 -->

- [x] Discussion categories + list, detail, comments/replies, mark answer — slice 2 <!-- req:github-0189 -->
- [x] Create/edit discussion — slice 2; polls/reactions/labels slice 42 (label picker add/remove via GraphQL labelable mutations, 8-reaction bar add/remove, upvote toggle, poll display with percentages + vote via addDiscussionPollVote, close/reopen/delete gated on viewerCan*; poll creation has no GraphQL mutation, stated in plan); slice 45 comment/reply reactions + upvote toggles and comment edit/delete gated on viewerCanUpdate/Delete <!-- req:github-0190 -->
- [x] Wiki pages list/view/edit/history — slice 22 (no wiki API exists: server clones <repo>.wiki.git per account, fetch+reset before reads, commit+push edits with viewer identity, token via askpass env only; page list with Home/sidebar/footer/header, rendered view with [[wiki-link]] navigation, full-text search, create/edit/rename/delete, first-page creation, per-page history + revision view; wiki URLs route in-app) <!-- req:github-0191 -->

## 15. Security / quality <!-- req:github-0192 -->

- [x] Dependabot alerts list/detail, dismiss — slice 2; slice 44 create fix PR (server re-fetches alert, bumps manifest to first patched version — package.json/composer.json/requirements*.txt/Cargo.toml/go.mod/Gemfile — on `dockflow/dependabot-*` branch and opens the PR; transitive/unsupported manifests refuse plainly, lockfiles refresh on install/CI) <!-- req:github-0193 -->
- [x] Code scanning alerts, secret scanning alerts — slice 2 <!-- req:github-0194 -->
- [x] Security policy, advisories (create/publish) — slice 12 (policy file view/edit/create in SECURITY.md/.github/docs locations, private vulnerability reporting toggle, advisories list by state, draft create/edit, publish/close, CVE request) <!-- req:github-0195 -->
- [x] Dependency graph + Dependabot config, dependency review on PRs — slice 12 (SPDX SBOM package list with filter, .github/dependabot.yml view/edit/create with shape validation, dependency-review diff for base...head refs with vulnerable additions flagged) <!-- req:github-0196 -->
- [x] CodeQL setup state — slice 12 (default-setup state/languages/schedule, enable/disable, query suite + threat model) <!-- req:github-0197 -->
- [x] Secret scanning push protection bypass requests — slice 12 (delegated-bypass list by status with secret types/locations, approve/deny with required audit message; raw REST route, Octokit has no method yet) <!-- req:github-0198 -->

## 16. Repository settings / admin <!-- req:github-0199 -->

- [x] General settings (features toggles: issues/projects/wiki/discussions) — slice 7 (Settings tab; merge options, template, sign-off, forking) <!-- req:github-0200 -->
- [x] Collaborators & teams access, pending invitations — slice 7 (add/remove, invitation permission edit/delete; teams listed) <!-- req:github-0201 -->
- [x] Branches/rulesets CRUD — slice 7 (create with common rules, enforcement toggle, delete; branch protection slice 5) <!-- req:github-0202 -->
- [x] Webhooks CRUD + deliveries/redelivery — slice 7 (create/enable-disable/delete, ping, deliveries, redeliver) <!-- req:github-0203 -->
- [x] Deploy keys CRUD — slice 7 (list/add/delete, read-only flag) <!-- req:github-0204 -->
- [x] Actions permissions, secrets/variables (see §7) — slice 7 (allowed actions, SHA pinning, workflow token defaults) <!-- req:github-0205 -->
- [x] Pages settings + deployment status — slice 7 (enable/disable, source branch/folder, custom domain, HTTPS, rebuild, status) <!-- req:github-0206 -->
- [x] Codespaces settings, Copilot settings — slice 26 (Account settings: codespaces list/create with machine picker/start/stop/delete, user development-environment secrets sealed-box encrypted server-side; organisation Copilot plan/policies/seat breakdown + seat list/assign/cancel; personal Copilot policy settings have no user-token API and are stated in the UI) <!-- req:github-0207 -->
- [x] Moderation: interaction limits, blocked users — interaction limits slice 7; blocked users slice 10 <!-- req:github-0208 -->
- [x] Danger zone: transfer/archive/delete (see §2) — slice 7 <!-- req:github-0209 -->

## 17. Shell integration (Dockflow) <!-- req:github-0210 -->

- [x] Everything in-app; external open only via explicit "Open in browser tab" — slice 1 <!-- req:github-0211 -->
- [x] Context targets: repo/issue/PR/notification — slice 1 (repo pre-existing) <!-- req:github-0212 -->
- [x] Omnibar search routes in-app — slice 1 <!-- req:github-0213 -->
- [x] Toolbar follows focused route (new issue/PR, notifications, refresh) — slice 17 (back/forward, new issue/PR for the route's repo, notifications with unread count, clone, refresh, route status readout) <!-- req:github-0214 -->
- [x] Keybindings: back/forward navigation, new issue, notifications — slice 17 (rebindable github.back/forward/new-issue/notifications, active-panel gated) <!-- req:github-0215 -->
- [x] Deep links: github.com URLs pasted/opened route into GitHub tab — slice 17 (paste anywhere in the panel outside text fields, omnibar submit; markdown/notification links already routed) <!-- req:github-0216 -->
- [x] Send issue/PR/repo to Agent/assistant-bridge/ACP (context bus) — slice 17 (producer fetches full thread/repo server-side: body, comments, branch/checks summary, README) <!-- req:github-0217 -->
- [x] Source Control integration: branch PR status, create PR from branch, checks — context-bus work (GitHubSection branch card with PR state/checks/review, create-PR dialog, send-failing-checks), evidenced slice 17 <!-- req:github-0218 -->
- [x] Clone repo into workspace from GitHub tab — slice 17 (repos.clone via toolbar/context action; local + SSH host, activates and opens Files) <!-- req:github-0219 -->
- [x] Persist last route/repo per account — slice 17 (per-account localStorage key, validated restore on panel open) <!-- req:github-0220 -->
- [x] i18n EN/CS/SK for all GitHub strings — slices 27-40: `repository.*` namespace (2165 keys, parity-gated) localises panel shell/nav/toolbar/context, repository list, repo header + all 16 tabs, shared state/comment components, Explore (trending/topics/marketplace/import/social preview/pinned), Wiki, Discussions, Gists and issue/PR thread detail + meta (review/pending review/inline comments, merge, labels/assignees/projects/milestone/reactions/lock/pin/draft/timeline, comment edit, thread edit) Actions (workflows/dispatch, runs/jobs/steps/logs/annotations/artifacts, pending deployments, caches, runners, workflow file editor, starter workflows, usage/billing; GitHub state/conclusion/status and annotation-level labels localised, unknown values pass through) Security (Dependabot/code-scanning/secret-scanning alerts + dismiss reasons, policy + private vulnerability reporting, advisories, dependency graph/review + Dependabot config, CodeQL default setup, bypass requests; alert/advisory/bypass state and severity labels localised, unknown values pass through) and Insights/Packages/Releases (pulse/activity/frequency/contributors/participation/punch-card day names/traffic/referrers/fork network; package scope/type/search/summary/visibility/version state/delete-restore confirm; release list/assets/downloads, tag comparison, create/edit dialog with explicit success/failure toasts) Codespaces/Copilot/connect dialog (codespace list/create/machine/secrets with state labels, organisation Copilot plan/policies/seats with plan/policy labels, device-flow connect dialog one-time-code steps/hostname/connected states) and issue relations/PR readiness/PR files (parent/sub-issues + progress, issue type, linked PRs/branches, transfer, convert-to-discussion; merge guidance badges, update branch, auto-merge/merge queue, required approvals/checks, CODEOWNERS, linked closing issues, check detail/annotations/re-run with review-decision/merge-method/queue/check/annotation labels localised, unknown values pass through; split/unified diff, ignore whitespace, viewed progress, file filter/tree, expand/collapse/mark-viewed aria, file-status labels) and code/refs (file modes preview/code/raw/blame/history, copy raw/permalink/raw-URL, symbols, GeoJSON/STL/CSV/binary previews, edit/rename/delete commit dialogs with localised commit-message seeds; branch create/rename/delete/compare, branch protection, commit list/detail/comments, revert/cherry-pick, tag create/delete; compare-status/file-status labels localised, unknown values pass through) incl. toasts/placeholders/aria/empty states; and global search/notifications/account (search types/sorts/syntax-help qualifier descriptions/saved searches/results paging; notification filters/grouping incl. date buckets, reason labels, save/done/unsubscribe, per-repo watch level; SSH/GPG keys, emails + primary-email privacy, blocked users, Sponsors, social accounts, tokens/sessions note; search-type/qualifier/date-bucket/reason/watch-level/key-kind/visibility labels localised, unknown values pass through) incl. toasts/placeholders/aria/empty states; and Projects (list scopes/search/state/create with hints, board/table/roadmap layouts + view filter aria, group-by/filter/include-archived, table + column labels, add draft/issue/PR, fields rename/type/options, settings/linked repositories/workflows read-only note/status updates; item kind, field-type, status and column labels localised, unknown values pass through, project/field/option/view names and item titles stay untranslated) incl. toasts/placeholders/aria/empty states; and settings/admin (general/features/merge options, collaborators/invitations/teams, rulesets, webhooks/deliveries, Actions permissions, secrets/variables, environments, deploy keys, Pages, moderation, danger zone; permission/visibility/enforcement/ruleset-rule labels localised, unknown values pass through, names/URLs/secret names stay untranslated) incl. toasts/placeholders/aria/empty states; and orgs (org list/detail tabs, people/teams/outside/invitations, team dialog + team members/repositories, org settings profile/member privileges incl. privilege catalogue labels, Actions permissions/allowed patterns/workflow defaults, org secrets/variables, audit log, SAML state; role/permission/privacy/visibility/base-permission/creation-type labels localised, names/logins/secret names stay untranslated) incl. toasts/placeholders/aria/empty states; and remaining chrome (repo-home About/clone/latest/languages/contributors/environments/deployments/community/code search, profile/social star/watch/fork/topics/create-repository, repo-detail issue/PR lists + create dialogs + create-file/upload, thread filter bar + template select, branch-from-issue label, editor loading) incl. toasts/placeholders/aria/empty states; hardcoded-chrome audit leaves only proper nouns (GitHub, SECRET_NAME/VARIABLE_NAME) <!-- req:github-0221 -->

## 18. Plan-converted contract residue (2026-12-30) <!-- req:github-0222 -->

Converted from `.agents/plans/github-client.md` (slices 1-44), <!-- req:github-0223 -->
`.agents/plans/github-codespaces-copilot.md` (slice 26),
`.agents/plans/github-dependabot-fix.md` (slice 44) and
`.agents/plans/github-without-gh-cli.md` (issue #1591). The parity
checklist above already carries the per-surface boxes; below is only
the contract residue it does not state. Counts, reconciled
2026-12-31: the parity checklist above is 172/176 checked with
exactly four open boxes (PAT list/create/revoke, sessions/security
log, pin/unpin, convert-to-discussion native); those four plus
social-preview upload — which likewise has no API, stays
display/download only, and is not a parity-checklist box — are the
five no-API items of #304. This section adds 7 checked / 1 open
(the `gh`-removal box, #1591), so the whole file is 179 checked /
5 open. The 171/176 figure in the github-client plan is stale by
one flipped box.

- [x] Server contract: all GitHub traffic is server-side through <!-- req:github-0224 -->
  Octokit with the signed-in user's token; the client is frontend
  only. Inputs are zod-validated; owner/repo match GitHub's naming
  rules; bodies are length-capped; list endpoints paginate
  (`octokit.paginate` or explicit page/perPage) and report
  `hasMore`. Errors map to tRPC codes with the GitHub status in the
  message; rate-limit responses surface the reset time. Procedure
  groups live in `packages/server/src/github*.ts` spread into
  `integrations`, auto-projected to MCP.
- [x] Client contract: one unified component, two densities <!-- req:github-0225 -->
  (sidebar compact, tab comfortable), same state model; navigation
  is an in-app route stack. Markdown `github.com` URLs route in-app
  when they name a repo/issue/PR/file; other links open in
  Dockflow's Browser tab; external system-browser navigation happens
  only from the explicit context-menu action, which itself targets
  the Browser tab. Context targets `github-repo`, `github-issue`,
  `github-pull`, `github-notification` with in-app actions first.
  Empty/loading/error states per surface; optimistic comment posting
  with server reconciliation; query invalidation after mutations.
- [x] Honest no-API limits are stated, never faked: trending is a <!-- req:github-0226 -->
  created-in-window-by-stars approximation (no trending API);
  Marketplace is topic search (no Marketplace API); repository
  import is server mirror-clone + mirror-push (Source Imports API
  retired; SSRF/DNS guard, askpass credentials, host-gated); wiki
  has no API, so the server clones `<repo>.wiki.git` per account
  under `data/github-wiki/` (token via askpass env, never
  argv/URL/config), fetch + hard-reset before every read/write,
  commits + pushes with the viewer identity; revert/cherry-pick
  have no API, so the server partial-clones into a throwaway data
  directory, runs real git (merge commits mainline `-m 1`), pushes
  `revert-<short>-<slug>` / `cherry-pick-<short>-<slug>` and opens
  the PR, conflicts abort naming files and create nothing;
  Projects views/workflows are read-only in GraphQL (workflow delete
  excepted); poll creation has no mutation (vote/display only);
  convert-to-discussion is a recreate flow with attribution.
- [x] Codespaces contract (slice 26): `githubCodespaces` (name, <!-- req:github-0227 -->
  display name, state, repo, branch, machine, idle timeout,
  retention expiry, last used, web URL), `githubCodespaceMachines`,
  `githubCreateCodespace` (inputs validated by the pure engine
  before the API call), `githubCodespaceAction` (start|stop|delete),
  `githubUpdateCodespace`, `githubCodespaceSecrets` (values
  write-only), `githubSetCodespaceSecret` (sealed-box encrypted
  server-side with the account public key; plaintext never leaves
  the server request), `githubDeleteCodespaceSecret`. Creation
  refused by org policy/billing surfaces GitHub's error verbatim;
  opening a codespace is the web URL GitHub returns, explicit user
  action.
- [x] Copilot contract (slice 26): org-scoped, and says so. <!-- req:github-0228 -->
  `githubCopilotOrgs` (plan, seat breakdown, public-code-suggestions
  and seat-management policies; orgs without Copilot/access settle
  to a plain note, never an error for the whole list),
  `githubCopilotSeats`, `githubCopilotSeatAction` (add|cancel).
  Personal Copilot settings have no user-token API; the UI states
  this instead of faking toggles. Pure engine
  `packages/client/src/lib/github-codespaces-copilot.ts` is shared by
  panel and server, unit-tested.
- [x] Dependabot fix PR contract (slice 44, #1594): pure engine <!-- req:github-0229 -->
  `packages/client/src/lib/github-dependabot-fix.ts` bumps the
  vulnerable dependency in its manifest to the alert's first patched
  version — `package.json` (dependencies/dev/peer/optional/overrides,
  `^`/`~` preserved), `requirements*.txt` (`==` rewritten,
  unpinned/range becomes `==patched`), `Cargo.toml` (string or
  `{ version }`, prefix kept), `go.mod` (`v` prefix added),
  `Gemfile` (`~> patched`), `composer.json` (`^` preserved);
  anything else refuses with a plain reason, never a silent no-op.
  Branch `dockflow/dependabot-<slug>-<version>`, git-ref safe. Server
  `githubDependabotCreateFixPr` re-fetches the alert server-side
  (never trusts client package/version), requires state `open` +
  first patched version + manifest path, reads the manifest on the
  default branch, creates the branch from the default-branch head
  (existing branch refuses naming it), commits, opens the PR,
  returns `{ number, url, branch, from, to }`. Lockfiles are not
  regenerated; the PR body states CI/install will refresh them.
  Transitive dependencies whose manifest entry is absent refuse
  plainly.
- [x] GitHub sign-in supports all options, all live (see <!-- req:github-0230 -->
  [auth.md](auth.md)): own OAuth public client_id device flow over
  plain HTTPS, PAT, and the kept `gh` device flow. Product API code
  paths use Octokit with the per-user token; no `gh` in panel code
  paths. Reusing gh's client_id directly is explicitly rejected.
- [ ] No `gh` dependency in repo tooling or CI (#1591 remainder): <!-- req:github-0231 -->
  one shared `.dev/scripts/github-api.ts` (Octokit) with token
  resolution `GH_TOKEN`/`GITHUB_TOKEN` env or a 0600 token file
  under `~/.config/dockflow/`, never the DB; write scripts
  (land-all, merge-queue, branch-hygiene, cleanup-branches,
  github-push, branch-protection) and read scripts off `gh`;
  Mac-mirror gh fallbacks deleted after one verified land cycle;
  git push credential via a repo-shipped `git credential` helper
  (`.dev/scripts/git-credential-dockflow.ts`, HTTPS remote with
  `x-access-token`) replacing `gh auth setup-git`; CI workflows off
  `gh` (up-to-date compare, release ops via github-script REST, no
  new dependency); a verify/ratchet gate fails if `gh` is spawned
  anywhere in packages/scripts/ops/workflows (allowlist: docs,
  copyable clone text, secret-scan regex). `gh` may remain an
  optional convenience for a human on their own machine and a kept
  sign-in option, never a dependency. Open decisions D2 (tooling
  token source: env-only vs token file) and D3 (CI release step)
  are recorded for step 3, not decided here.
