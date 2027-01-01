# Plan + contract: GitHub client (full parity) <!-- req:github-client-0001 -->

Preserved contract detail (former plan: github-client.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:github-client-0002 -->

Status: slices 1-39 implemented 2026-12-27 (slice 39: i18n orgs surfaces — org list/detail, people/teams/outside/invitations, team dialog/members/repositories, org settings profile/privileges/Actions/secrets/audit/SAML localised EN/CS/SK (+224 keys, `repository.orgsPage.*`, 1996 total), role/permission/privacy/visibility labels localised; slice 38: i18n settings/admin surfaces — general/features/merge options, collaborators/invitations/teams, rulesets, webhooks/deliveries, Actions permissions, secrets/variables, environments, deploy keys, Pages, moderation, danger zone localised EN/CS/SK (+223 keys, `repository.settingsPage.*`, 1772 total), permission/visibility/enforcement/ruleset-rule labels localised with raw pass-through; slice 37: i18n Projects surfaces — list scopes/search/state/create, board/table/roadmap detail, add draft/issue/PR, fields, settings/linked repositories/workflows/status updates, item cards localised EN/CS/SK (+132 keys, `repository.projectsPage.*`, 1549 total), kind/field-type/status/column labels localised with raw pass-through; slice 36: i18n global-search/notifications/account surfaces — search types/sorts/syntax help/saved searches, notification filters/grouping/reasons/watch level, SSH/GPG keys/emails/blocked/Sponsors/social accounts localised EN/CS/SK (+185 keys, `repository.globalSearch/inbox/accountPage.*`, 1417 total), type/qualifier/bucket/reason/watch-level labels localised with raw pass-through; slice 35: i18n code/refs surfaces — file view modes/previews/symbols/edit-rename-delete commit dialogs, branches/tags/commits/compare/protection/revert-cherry-pick localised EN/CS/SK (+138 keys, `repository.code/refs.*`, 1232 total), compare-status/file-status labels localised with raw pass-through; slice 34: i18n issue-relations/PR-readiness/PR-files surfaces — parent/sub-issues/progress/type/linked PRs+branches/transfer/convert, merge readiness badges/update-branch/auto-merge/queue/approvals/checks/CODEOWNERS/closing issues/check detail+annotations+re-run, diff split-unified/ignore-whitespace/viewed/filter/tree localised EN/CS/SK (+144 keys, `repository.relations/readiness/prFiles.*`, 1094 total), review-decision/merge-method/queue/check/annotation/file-status labels localised with raw pass-through; slice 33: i18n Codespaces/Copilot/connect-dialog surfaces — codespace list/create/machine/secrets, organisation Copilot plan/policies/seats, device-flow connect dialog localised EN/CS/SK (+110 keys, `repository.codespaces/copilot/connectDialog.*`, 950 total), state/plan/policy/secret-validation labels localised with raw pass-through; slice 32: i18n Insights/Packages/Releases surfaces — Insights pulse/activity/contributors/punch-card/traffic/forks, Packages scope/search/visibility/version delete-restore, Releases list/assets/tag comparison/create-edit dialog localised EN/CS/SK (+125 keys, `repository.insights/packages/releases.*`, 840 total), explicit success/failure toast pairs; slice 31: i18n Security surfaces — Security tab alerts/policy/advisories/dependencies/CodeQL/bypass localised EN/CS/SK (+185 keys, `repository.security.*`, 715 total), state/severity labels localised with raw pass-through; slice 30: i18n Actions surfaces — Actions tab + workflow file editor/starters/usage localised EN/CS/SK (+124 keys, `repository.actions.*`, 530 total), state/conclusion/status labels localised with raw pass-through; slice 29: i18n thread surfaces — issue/PR thread detail + meta localised EN/CS/SK (+140 keys, `repository.thread.*`, 406 total), review/pending/inline, merge, labels/assignees/projects/milestone/reactions/lock/pin/draft/timeline included; slice 28: i18n deep surfaces — Explore/Wiki/Discussions/Gists localised EN/CS/SK (+165 keys, `repository.discovery/wiki/discussion/gist.*`; discovery named to avoid the `repository.explore` nav-label string), toasts/placeholders/aria/empty states included, smoke 54/54; slice 27: i18n — `repository.*` EN/CS/SK namespace (101 keys; named to avoid the existing top-level `github` panel-title string), parity-gated, wiring panel shell, repository list, repo header + 16 tabs and shared comment/state components; deep surfaces remain annotated in parity; slice 26: Codespaces + Copilot settings — account-settings sections for codespace list/create (machine picker)/start/stop/delete/update, user development-environment secrets sealed-box encrypted server-side, organisation Copilot plan/policies/seat breakdown with seat list/assign/cancel (personal Copilot policies have no user-token API, stated); contract .agents/requirements/github-codespaces-copilot.md; slice 25: GitHub Enterprise hostname — connect-dialog hostname field (github.com default, GHES hostname[:port], loopback/private literals refused), per-account hostname column, gh device flow --hostname, identity + Octokit via https://HOST/api/v3, clone/wiki/import/commit-op URLs follow the host, token adoption scans hosts.yml; enterprise deep-link routing + Better Auth provider token stay github.com; slice 24: revert/cherry-pick — GitHub has no API for either, so the server partial-clones into a throwaway data/ directory, checks out the target branch, runs real `git revert --no-edit` / `git cherry-pick -x` (merge commits use mainline `-m 1`), pushes `revert-<short>-<slug>` / `cherry-pick-<short>-<slug>` and opens the PR; conflicts abort cleanly naming the conflicting files and create nothing, already-applied commits report plainly, no-push-access is refused up front; commit dialog gains the target-branch picker, both actions, PR navigation and local-command guidance; host-access gated, token via askpass env; slice 23: discovery — Explore route with trending approximation (created-in-window by stars, no trending API, stated), featured topics + topics browse, Marketplace Actions/apps via topic search (no Marketplace API), repository import by server mirror-clone + mirror-push (Source Imports API retired; SSRF/DNS guard, askpass credentials, host-gated), social-preview display/download (no upload API), pinned/pinnable/remaining state (no pin mutation); slice 22: wiki — GitHub has no wiki API, so the server clones <repo>.wiki.git per account under data/github-wiki/ (token via askpass env, never argv/URL/config), fetch+hard-reset before every read/write, commits+pushes create/edit/rename/delete with the viewer identity, first-page push initialises an empty wiki; Wiki tab with page list, sidebar/footer rendering, [[wiki-link]] navigation, full-text search, history + revision view; slice 21: organisation settings — profile + member privileges, Actions permissions/allowed-action patterns/workflow-token defaults, org secrets/variables with visibility, audit log with actor/action filters, SAML/SSO state display (no SAML write API, stated); slice 20: PR detail completion — full diff view (split/unified, ignore-whitespace, file tree + filter, viewed checkboxes synced via markFileAsViewed), Copilot assignee via suggestedActors/addAssigneesToAssignable, PR-detail project picker; slice 19: Actions completion — workflow file view/edit with shape validation, starter-workflow catalogue, usage/billing minutes aggregated from job durations, compare tags from a release; slice 18: repository-home completion — GeoJSON map + binary/ASCII STL shaded previews, in-file symbol navigation jumping Monaco to declarations, About sidebar editor (description/website/topics) + environments with protection rules, code-search jump-to-line via fragment resolution and blob #L anchors; slice 17: shell integration — in-panel route history with back/forward, toolbar follows the focused route (new issue/PR, notifications, clone, refresh), rebindable keybindings, paste + omnibar github.com deep links, clone into workspace from toolbar/context menu, last route persisted per account, context-bus capture fetches the full issue/PR/repo server-side; slice 16: issue relationships + development — sub-issues/parent with progress, organisation issue types, transfer issue, linked PRs + linked development branches, saved replies (local), convert-to-discussion recreate flow (no GitHub convert API); slice 15: PR merge readiness — mergeability/conflicts guidance + behind-by, update branch, GraphQL auto-merge + merge queue, CODEOWNERS owners for changed files + required-review state from branch protection, linked closing issues, check detail with output/annotations + re-request/workflow/failed-jobs re-run; slice 14: issue/PR filters + templates — structured label/author/assignee/mentioned/milestone/reviewer/draft filters plus raw search syntax through the search API, issue markdown templates + YAML issue forms (fields, required validation, dropdown/checkboxes, config.yml blank-issues/contact links) and PR templates (root/docs/.github + template directory) in the create dialogs; slice 11: Projects (ProjectV2) — viewer/owner/repo list, board/table/roadmap detail from the project's own views, create/copy/edit/delete, fields, items/drafts, field values, archive, workflows + status updates, project URLs route in-app, repo Projects tab; views/workflows read-only in the GraphQL API and annotated; slice 10: account settings — SSH authentication/signing keys, GPG keys, emails + primary-email privacy, blocked users, social accounts, Sponsors state, `settings/keys`-style URLs route in-app; PATs/sessions have no user-token API and are annotated, not faked; slice 9: global search UI with type tabs (code/repos/issues/PRs/users/orgs/commits/discussions, sort, syntax help, saved searches) + notifications inbox (done/save/unsubscribe, group by repo/date, search, per-repo watch level, unread pinned-app badge with 60s polling); slice 8: code browsing — Monaco read-only file view with line numbers, blame (GraphQL ranges) + file history, raw/permalink/raw-URL copy, image/CSV-TSV/PDF/notebook previews, edit/create/delete/rename/upload files with commit dialogs, code search with text-match fragments, repo-home sidebar (clone URLs HTTPS/SSH/CLI + copy, ZIP/tarball download, latest commit, languages bar, contributors, latest release, deployments, community-standards checklist); slice 7: repository Settings tab — general/feature/merge settings, rename/visibility/default branch, collaborators/invitations/teams, rulesets, webhooks+deliveries, deploy keys, Actions permissions, secrets/variables at repo/org/environment scope with server-side sealed-box encryption (`packages/server/src/github-sealed-box.ts`, Node X25519 + @noble/ciphers, no new dependency), environments+protection, deployment approvals in Actions run detail, Pages, interaction limits, danger zone transfer/archive/delete with typed confirmation; slice 6: issue/PR thread management — labels, assignees, milestones, reactions, comment edit/delete, lock/pin, dependencies, timeline, PR edit/draft/head-branch; slice 2: review submission/pending/request-reviewers, gists, orgs/teams, discussions, security alerts; slice 5: branches/tags/commits/compare/protection; slice 3: Actions workflows/dispatch/re-run/cancel/delete, job logs+annotations, artifacts, caches, runners, release CRUD+generated notes+asset download; smoke-verified, live verification after API restart); remainder tracked in <!-- req:github-client-0003 -->
`.agents/requirements/github.md`. Positive statements only; this file is the contract
the code is built against.

## Goal <!-- req:github-client-0004 -->

Dockflow contains a complete GitHub client. Every GitHub surface the maintainer uses <!-- req:github-client-0005 -->
— repositories, code, issues, pull requests, reviews, checks, Actions,
releases, notifications, search, gists, organisations, projects — opens,
reads, and writes inside the GitHub tab. The external website is an explicit
user choice only: a context-menu action "Open in browser tab" hands the URL
to Dockflow's own Browser tab. Nothing navigates to an external browser by
default, and no row is a bare external link.

## Contract <!-- req:github-client-0006 -->

### 1. Server (`packages/server/src/github.ts`, tRPC `integrations.*`) <!-- req:github-client-0007 -->

All GitHub traffic is server-side through Octokit with the signed-in user's <!-- req:github-client-0008 -->
token. The client is frontend only. Inputs are zod-validated; owner/repo
match GitHub's naming rules; bodies are length-capped; list endpoints are
paginated with `octokit.paginate` or explicit `page`/`perPage` and report
`hasMore`. Errors map to tRPC codes with the GitHub status in the message;
rate-limit responses surface the reset time.

Procedures (slice 1 ✅, later slices in parity checklist): <!-- req:github-client-0009 -->

<!-- req:github-client-0010 -->

| Procedure | Shape |
| --- | --- |
| `githubViewer` ✅ | login, name, avatar, counts (repos/followers/following) | <!-- req:github-client-0050 -->
| `githubRepos` ✅ | **all** accessible repos via pagination (affiliation owner/collaborator/organization_member), sort/direction/visibility inputs, rich row fields (description, language, stars, forks, open issues, default branch, pushedAt, topics, archived/fork/template flags, owner avatar) | <!-- req:github-client-0051 -->
| `githubRepo` ✅ | repo detail + README markdown (null when absent) + license/topics/homepage/counts | <!-- req:github-client-0052 -->
| `githubRepoContents` ✅ | directory listing or file content (base64 decoded server-side, 512 KiB cap, binary flagged) at optional ref | <!-- req:github-client-0053 -->
| `githubBranches` ✅ | all branches, protected flag, head sha | <!-- req:github-client-0054 -->
| `githubCommits` ✅ | paged commits for ref/path, author, message, verification | <!-- req:github-client-0055 -->
| `githubIssues` ✅ | paged, state filter, labels/assignees/comments count | <!-- req:github-client-0056 -->
| `githubIssue` ✅ | issue detail + all comments (paginated, capped) | <!-- req:github-client-0057 -->
| `githubCreateIssue` ✅ | title/body/labels/assignees | <!-- req:github-client-0058 -->
| `githubComment` ✅ | comment on issue or PR (same endpoint) | <!-- req:github-client-0059 -->
| `githubUpdateIssue` ✅ | state/title/body | <!-- req:github-client-0060 -->
| `githubPullRequests` ✅ | paged, state filter, head/base refs, draft | <!-- req:github-client-0061 -->
| `githubPullRequest` ✅ | PR detail + comments + reviews + changed files (patch capped) + check runs for head sha | <!-- req:github-client-0062 -->
| `githubCreatePullRequest` ✅ | title/body/head/base/draft | <!-- req:github-client-0063 -->
| `githubMergePullRequest` ✅ | merge/squash/rebase | <!-- req:github-client-0064 -->
| `githubActionRuns` ✅ | workflow runs for repo, status/conclusion/branch/event | <!-- req:github-client-0065 -->
| `githubActionRun` ✅ | run detail + jobs + steps | <!-- req:github-client-0066 -->
| `githubReleases` ✅ | releases with assets, draft/prerelease flags | <!-- req:github-client-0067 -->
| `githubNotifications` ✅ | paged notifications, unread/participating filters, subject type/repo/reason | <!-- req:github-client-0068 -->
| `githubMarkNotificationRead` ✅ / `githubMarkAllNotificationsRead` ✅ | thread / all | <!-- req:github-client-0069 -->
| `githubSearch` ✅ | repositories + issues/PRs search (GitHub search API) | <!-- req:github-client-0070 -->

Slice 2 procedures: githubSubmitReview/CreatePendingReview/SubmitPendingReview/DeletePendingReview/RequestReviewers/ReviewComments/ReplyReviewComment/ResolveReviewThread; githubGists/Gist/CreateGist/UpdateGist/DeleteGist/StarGist/ForkGist/CommentGist; githubOrgs/Org/CreateTeam/UpdateTeam/DeleteTeam/TeamMembers/AddTeamMember/RemoveTeamMember/TeamRepos/SetTeamRepo/RemoveTeamRepo/OrgMemberRole/RemoveOrgMember; githubDiscussions/Discussion/CreateDiscussion/CommentDiscussion/MarkDiscussionAnswer/UpdateDiscussion (GraphQL); githubSecurityAlerts/DismissSecurityAlert (dependabot/code-scanning/secret-scanning unified, unavailable state). Routes add gists/gist/orgs/org/discussion + repo discussions/security tabs. <!-- req:github-client-0011 -->

Slice 3 procedures live in `packages/server/src/github-actions.ts` <!-- req:github-client-0012 -->
(`githubActionsProcedures`, spread into `integrations`): workflows list,
dispatch-input parsing from workflow YAML server-side
(`packages/lib/src/github-workflow-inputs.ts`, unit-tested), enable/disable,
dispatch, re-run all/failed, cancel, delete run, job logs (1M-char cap,
client search + download), check annotations, run artifacts
(list/download/delete, 32 MB base64 cap), Actions caches (list/usage/
delete), self-hosted runners, release detail/create/edit/delete,
generated notes, asset download/delete. Client: `actions.tsx` +
`releases.tsx` tabs.

Slice 4 procedures live in `packages/server/src/github-social.ts` <!-- req:github-client-0013 -->
(`githubSocialProcedures`, spread into `integrations`): profile
(identity, pinned repos + contribution calendar via GraphQL),
followers/following + follow/unfollow, starred/watching lists,
per-repo star/watch state + toggles, fork (account/org, name,
default-branch-only), create repository (visibility, auto-init,
.gitignore/license templates, org), topics edit, rate-limit status.
Client: `social.tsx` (profile route, header star/watch/fork, topics
editor, create-repo dialog); github.com/<login> URLs route in-app.

Slice 6 procedures live in `packages/server/src/github-threads.ts` <!-- req:github-client-0014 -->
(`githubThreadsProcedures`, spread into `integrations`, auto-MCP):
labels list/create/update/delete + set-on-thread, assignable users +
add/remove assignees, milestones list/create/update/delete +
set-on-thread, comment update/delete, reactions list/set (thread and
comment), lock/unlock, pin/unpin (GraphQL), blocked-by/blocking
dependencies, timeline events, PR update, draft conversion (GraphQL),
delete/restore head branch. Issues and PRs share the issues endpoints
for labels/assignees/milestone/lock/reactions. Client:
`thread-meta.tsx` (ThreadMeta panel, ReactionsBar, CommentTools,
EditThread) wired into issue and PR detail.

Slice 8 procedures live in `packages/server/src/github-code.ts` <!-- req:github-client-0015 -->
(`githubCodeProcedures`, spread into `integrations`, auto-MCP):
repo-home aggregate (languages/contributors/latest commit/community/
deployments/latest release, sections degrade independently), blame,
code search, write/upload/delete/rename file, archive download.
Pure helpers in `packages/lib/src/github-code.ts` (unit-tested); client in
`code.tsx` + lazy `code-editor.tsx` (Monaco) + `repo-home.tsx`.

Slice 19 procedures live in `packages/server/src/github-actions-extra.ts` <!-- req:github-client-0016 -->
(`githubActionsExtraProcedures`, spread into `integrations`, auto-MCP):
`githubWorkflowFile` (YAML + name/triggers/jobs summary + problems),
`githubSaveWorkflowFile` (path pinned to `.github/workflows/*.yml`,
shape-validated in `packages/lib/src/github-actions.ts` before commit),
`githubStarterWorkflows` (10 starters, existing filenames marked),
`githubActionsUsage` (last 10/30/50 completed runs; billable minutes
per job rounded up with OS multipliers, aggregated server-side from
job timestamps because GitHub's run-timing endpoint is closing down).
Pure helpers in `packages/lib/src/github-actions.ts` (unit-tested); client in
`workflow-file.tsx` (editor dialog, starters, usage) wired into the
Actions tab, plus release tag comparison in `releases.tsx` over the
existing `githubCompare`.

Slice 18 procedures extend `packages/server/src/github-code.ts`: <!-- req:github-client-0017 -->
`githubUpdateRepoAbout` (description/homepage via repos.update, topics
via replaceAllTopics, normalised by `parseTopics`) and
`githubFilePreviewBytes` (capped base64 for binary STL), plus
environments in the `githubRepoHome` aggregate. Pure helpers in
`packages/lib/src/github-repo-home.ts` (GeoJSON projection, STL binary/ASCII
shaded isometric polygons, symbol extraction, highlight-line
resolution; unit-tested). File routes carry `line`/`highlight`;
code-search results pass their fragment and the file view reveals the
matched line.

Slice 11 procedures live in `packages/server/src/github-projects.ts` <!-- req:github-client-0018 -->
(`githubProjectsProcedures`, spread into `integrations`, auto-MCP):
Projects (ProjectV2, GraphQL) list for viewer/org/repo scopes, project
detail (fields incl. single-select options + iterations, views,
workflows, linked repositories, status updates, items with normalised
field values), create/copy/update/delete project, create/update/delete
field, add issue/PR by URL-or-number resolution + draft issue,
update/clear item field value, archive/unarchive/delete item, convert
draft to issue, link/unlink repository, delete workflow, status
updates. Pure board/roadmap/filter/progress logic in
`packages/lib/src/github-projects.ts` (unit-tested); client in `projects.tsx`
(board/table/roadmap layouts from the project's own views). GitHub's
GraphQL API exposes views and workflows read-only (workflow delete
excepted), so view/workflow creation stays annotated in parity.

Slice 12 procedures live in `packages/server/src/github-security.ts` <!-- req:github-client-0019 -->
(`githubSecurityProcedures`, spread into `integrations`, auto-MCP):
security policy file (SECURITY.md / .github / docs lookup, create/edit
with a commit) + private vulnerability reporting toggle, repository
advisories (list by state, create/edit draft, publish/close, CVE
request), dependency graph (SPDX SBOM packages, capped) +
dependency-review diff (base...head), Dependabot config file
(view/edit/create, shape-validated in `packages/lib/src/github-security.ts`),
CodeQL default setup (state/languages, enable/disable, query suite,
threat model), and delegated push-protection bypass requests
(list by status, approve/deny with audit message; raw REST route
`GET|PATCH /repos/{owner}/{repo}/bypass-requests/secret-scanning`
because Octokit has no method for it yet, payload mapped defensively
without secret values). Features a repository has not enabled answer
`unavailable`, matching the alerts tab. Client: security tab sections
(Alerts/Policy/Advisories/Dependencies/CodeQL/Bypass requests) in
`security.tsx` + `security-sections.tsx` + `security-dependencies.tsx`.

Slice 13 procedures live in `packages/server/src/github-insights.ts` <!-- req:github-client-0020 -->
(`githubInsightsProcedures`, spread into `integrations`, auto-MCP):
repository insights aggregate (pulse, contributor statistics, commit
activity, code frequency, participation, punch card, traffic
views/clones/top paths/referrers, fork network; each section answers
`unavailable` independently for HTTP 202 statistics-still-computing
and traffic without push access) and owner packages (list across
container/npm/maven/nuget/rubygems/docker with this-repository
filter, package detail, versions active/deleted, delete/restore
package and version; user-vs-org resolved server-side). Pure
summaries in `packages/lib/src/github-insights.ts` (unit-tested); client in
`insights.tsx` + `packages.tsx` repo tabs; `/insights`, `/pulse`,
`/graphs`, `/network` and `/packages` URLs route in-app.

Slice 14 procedures live in `packages/server/src/github-thread-discovery.ts` <!-- req:github-client-0021 -->
(`githubThreadDiscoveryProcedures`, spread into `integrations`, auto-MCP):
`githubThreadSearch` (structured filters + raw search syntax compiled by
`buildThreadSearchQuery` in `packages/lib/src/github-thread-discovery.ts`, search API,
total/incomplete reported) and `githubTemplates` (issue templates/forms +
config.yml from `.github/ISSUE_TEMPLATE/`, legacy single-template fallback;
PR templates from root/docs/.github and the PULL_REQUEST_TEMPLATE directory;
parsed server-side, issue-form bodies rendered GitHub-style with
`renderIssueFormBody`). Client: `thread-discovery.tsx` filter bars on the
Issues/Pull requests tabs + template picker/form fields in the create dialog.

Slice 15 procedures live in `packages/server/src/github-pr-readiness.ts` <!-- req:github-client-0022 -->
(`githubPrReadinessProcedures`, spread into `integrations`, auto-MCP):
`githubPullRequestReadiness` (mergeable state + guidance from
`mergeGuidance`, behind/ahead via compare, GraphQL review decision /
auto-merge request / merge-queue entry / closing-issue references with
body keyword-parse fallback, CODEOWNERS from `.github/CODEOWNERS`,
`CODEOWNERS` or `docs/CODEOWNERS` matched against changed files with
last-rule-wins, required approvals + code-owner review state from
branch protection; each section degrades independently),
`githubUpdatePullRequestBranch` (expected head sha guard),
`githubSetPullRequestAutoMerge` and `githubSetPullRequestMergeQueue`
(GraphQL mutations; REST has no endpoints), `githubCheckDetail`
(output title/summary/text + annotations) and `githubRerunCheck`
(re-request check, or Actions workflow / failed-jobs re-run resolved
from the check's details URL). Pure logic in
`packages/lib/src/github-pr-readiness.ts` (unit-tested); client merge-readiness
card + expandable check rows in `pr-readiness.tsx`, wired into the PR
detail conversation and checks sections.

Slice 16 procedures live in `packages/server/src/github-issue-relations.ts` <!-- req:github-client-0023 -->
(`githubIssueRelationsProcedures`, spread into `integrations`, auto-MCP):
`githubIssueRelations` aggregate (parent + sub-issues via REST,
progress, issue type + organisation type list, linked branches and
linked PRs from timeline cross-references via GraphQL; sections
degrade independently), `githubAddSubIssue` / `githubRemoveSubIssue`
/ `githubCreateSubIssue`, `githubSetIssueType` (GraphQL
`updateIssueIssueType`), `githubTransferIssue` (GraphQL
`transferIssue`), `githubCreateLinkedBranch` (GraphQL
`createLinkedBranch` from the default branch head) and
`githubConvertIssueToDiscussion` (recreate with attribution +
cross-link + close as not planned; GitHub has no convert mutation,
and the UI states this). Pure logic in
`packages/lib/src/github-issue-relations.ts` (unit-tested: reference parsing,
progress, linked-PR normalisation, saved replies, converted body);
client `issue-relations.tsx` in the issue detail plus saved replies
in the shared comment composer (localStorage — no saved-replies API).

Later slices add: wiki, GeoJSON/3D preview, clone-to-workspace. <!-- req:github-client-0024 -->
Each lands with its parity boxes flipped only after verification.

### 2. Client (`packages/client/src/components/GitHubBrowser.tsx` + `packages/client/src/components/github/`) <!-- req:github-client-0025 -->

One unified component, two densities (sidebar compact, tab comfortable), <!-- req:github-client-0026 -->
same state model. Navigation is an in-app route stack:

<!-- req:github-client-0027 -->

```ts
type GitHubRoute =
  | { kind: 'home' }                                   // repo list + notifications entry
  | { kind: 'repo'; tab: RepoTab }                     // overview/files/branches/commits/issues/pulls/actions/releases
  | { kind: 'issue'; number: number }
  | { kind: 'pull'; number: number }
  | { kind: 'file'; path: string; ref?: string }
  | { kind: 'notifications' };
```

- Repo list: search (name/description/language/topic), sort (updated/ <!-- req:github-client-0028 -->
  pushed/name/stars/forks/issues), filters (visibility, fork/archived,
  owner/org), count of all repos, virtualised when large.
- Repo detail tabs: Overview (description, stats, topics, README rendered <!-- req:github-client-0029 -->
  markdown), Files (tree browsing + file view with syntax/plain rendering),
  Branches, Commits, Issues, Pull requests, Actions, Releases.
- Issue/PR detail: body + comments rendered markdown, labels, assignees, <!-- req:github-client-0030 -->
  state actions (close/reopen), comment composer, PR checks + reviews +
  changed files with patches, merge controls.
- Create flows: new issue, new PR (head/base pickers from branches). <!-- req:github-client-0031 -->
- Notifications: list, unread filter, mark read / mark all, click routes <!-- req:github-client-0032 -->
  in-app to the issue/PR/repo.
- Markdown links: `github.com` URLs route in-app when they name a repo/ <!-- req:github-client-0033 -->
  issue/PR/file; other links open in Dockflow's Browser tab. External
  system-browser navigation happens only from the explicit context-menu
  action, which itself targets the Browser tab.
- Context targets: `github-repo`, `github-issue`, `github-pull`, <!-- req:github-client-0034 -->
  `github-notification` with in-app actions first (Open, Copy name/URL),
  "Open in browser tab" last.
- Omnibar: repos + issues/PRs of the selected repo + GitHub search; <!-- req:github-client-0035 -->
  selecting routes in-app.
- Toolbar contributions follow the focused route (refresh, new issue/PR, <!-- req:github-client-0036 -->
  notifications, back).
- Empty/loading/error states per surface; optimistic comment posting with <!-- req:github-client-0037 -->
  server reconciliation; query invalidation after mutations.

### 3. Verification <!-- req:github-client-0038 -->

- `.dev/scripts/github-smoke.ts`: pagination merge, URL→route parsing, markdown <!-- req:github-client-0039 -->
  link routing, input validation — pure-logic, no credentials.
- Headless: signed-out/connect states and, with a test account, panel <!-- req:github-client-0040 -->
  rendering; live data verified by a connected account (its token
  never leaves the server; agents never use the user's credentials).
- Parity boxes in `.agents/requirements/github.md` flip only after the item works <!-- req:github-client-0041 -->
  end-to-end in the live client.

## Non-goals <!-- req:github-client-0042 -->

- Replacing the local Git tab (Source Control stays the working-copy UI; <!-- req:github-client-0043 -->
  the context-bus plan joins them: branch PR status, create-PR from branch).
- GitHub Enterprise Server in slice 1 (hostname becomes a setting when <!-- req:github-client-0044 -->
  needed; device flow already parameterises hostname).

Slice 40 localises the remaining chrome (`repository.homePage.*`, <!-- req:github-client-0045 -->
`repository.socialPage.*`, `repository.detailPage.*`,
`repository.filterBar.*`; +169 keys, 2165 total): repo-home
About/clone/latest commit/languages/release/contributors/
environments/deployments/community standards/code search,
profile/social (tabs, follow/star/watch/fork, topics,
create-repository, star toggle), repo-detail issue/PR state
filters/lists, create issue/PR dialogs, create-file/upload bar,
thread filter bar + template select, branch-from-issue label and
editor loading state, including toasts, placeholders, aria labels,
empty states and interpolated counts. A hardcoded-chrome audit of
every github component leaves only proper nouns (GitHub,
SECRET_NAME/VARIABLE_NAME placeholders), closing the i18n parity
box (171/176; the other 5 open boxes have no GitHub API).

Slice 41 completes Enterprise deep-link routing (the slice-25 <!-- req:github-client-0046 -->
remainder): `parseGitHubUrl`/`gitHubRouteUrl`/
`extractGitHubRouteFromText` take the connected hostname —
GHES web paths, `/api/v3/repos/...` and `/gist/...` route in-app
from markdown links, panel paste and the omnibar; canonical
copy/open-in-browser URLs, file permalinks, raw URLs
(`HOST/<repo>/raw/...`) and clone commands (HTTPS/SSH/`GH_HOST=`
CLI) follow the connected host. URLs for any other host never
route in-app, so an Enterprise link cannot silently open
same-named github.com content (and vice versa). github.com
behaviour is unchanged; junk hostnames fall back to github.com.
Parity stays 171/176 (the 5 open boxes have no GitHub API).

Slice 42 closes the discussion partials: labels (picker over repo <!-- req:github-client-0047 -->
labels, add/remove diff via labelable mutations), reactions
(8-content bar, add/remove), upvote toggle, poll display +
addDiscussionPollVote, close/reopen/delete (viewerCan-gated).
Poll creation has no GraphQL mutation — vote/display only.
Parity stays 171/176.

Slice 43 closes the PR review partials: GraphQL reviewThreads <!-- req:github-client-0048 -->
enriches REST review comments with thread id + resolved/outdated
state (empty-map fallback), resolve/unresolve from the thread,
suggested changes (```suggestion insert template, preview, apply
as a commit on the head branch; the server re-derives the
suggestion from the comment and refuses a moved head or left-side
lines), and a Request Copilot review button (REST bot reviewer
login `copilot-pull-request-reviewer[bot]`). Parity stays 171/176.

Slice 44 closes the Dependabot create-PR remainder <!-- req:github-client-0049 -->
(`.agents/requirements/github-dependabot-fix.md`): open alerts get a Create
fix PR button; the server re-fetches the alert, bumps the manifest
to the first patched version and opens the PR. Parity stays 171/176.
