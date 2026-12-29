# Repository i18n (slices 27-39)

Contract for the last actionable Repository parity box
(`.agents/notes/requirements/github.md`: "i18n EN/CS/SK for all GitHub strings"). The other
five open boxes have no GitHub API (PATs, sessions, pin mutation, social
preview upload, native convert-to-discussion) and stay annotated.

## Approach

- One `repository.*` namespace in the existing i18n resources
  (`packages/client/src/i18n/index.ts` EN inline, `cs.ts`/`sk.ts` lazy), so the shipped
  parity gate (`.dev/tests/unit/i18n-parity.test.ts`) covers every new key:
  same keys, non-empty, same `{{placeholders}}` in all three locales.
- Components read strings with `useTranslation()` and `t('repository.…')`;
  non-component helpers use the shared `i18n` instance, matching
  `relativeTime`/`formatBytes` in `packages/client/src/components/github/shared.tsx`.
- User/GitHub content (repo names, descriptions, topics, logins, branch
  names, markdown) is never translated; only Dockflow chrome copy is.
- Counts use interpolation (`{{visible}}`, `{{total}}`, `{{count}}`) so
  word order is locale-owned.

## Slice 27 scope (shell + highest-traffic surfaces)

- Panel shell (`GitHubBrowser.tsx`): nav/toolbar/context labels,
  back/forward, new issue/PR, notifications, clone, refresh, sign-in and
  empty states.
- Repository list (`repo-list.tsx`): search, sort/visibility/owner
  filters, hide forks/archived, counts, badges, error/empty states.
- Repository detail header + tab strip (`repo-detail.tsx`): all 16 tab
  labels, visibility/fork/archived badges, pushed readout, README empty
  state, load errors.
- Shared components (`shared.tsx`): unknown user, state badges
  (open/closed/merged/draft), no-description, commented readout, comment
  composer + saved replies.

## Remainder (box stays open, annotated)

Slice 28 moves Explore (trending/topics/marketplace/import/social
preview/pinned note), Wiki, Discussions and Gists onto the same
namespace (`repository.discovery.*` (named to avoid the `repository.explore` nav label), `repository.wiki.*`,
`repository.discussion.*`, `repository.gist.*` plus shared
cancel/edit/delete/history/reply keys), including toasts, placeholders,
aria labels, empty/error states and interpolated counts. Server-returned
notes and GitHub/user content stay untranslated.

Slice 29 moves issue/PR thread detail and meta onto the same namespace
(`repository.thread.*`, +140 keys, 406 total): issue/PR headers,
close/reopen/merge, conversation/files/checks sections, review +
pending review + inline comments, labels/assignees/projects/milestone,
reactions, lock/pin/draft/head-branch, timeline/dependencies, comment
edit/delete and thread edit, including toasts, placeholders, aria
labels and interpolated counts. It also restores the missing `Check`
icon import in `thread-detail.tsx` (Approve button).

Slice 30 moves the Actions tab and workflow-file surfaces onto the
same namespace (`repository.actions.*`, +124 keys, 530 total):
workflows (view/edit, dispatch dialog, enable/disable), runs with
re-run/cancel/delete, jobs/steps, log search/download + truncation,
annotations, artifacts, pending deployments, caches, self-hosted
runners, the workflow file editor (path/summary/commit message),
starter workflows and usage/billing minutes, including toasts,
placeholders, aria labels and interpolated counts. GitHub
state/conclusion/status values and annotation levels localise through
`actionsStatusLabel` with unknown values passing through raw; starter
categories, workflow/job names and log content stay untranslated.

Slice 31 moves the Security tab onto the same namespace
(`repository.security.*`, +185 keys, 715 total): alerts
(Dependabot/code scanning/secret scanning, dismissal reasons),
security policy + private vulnerability reporting, advisories,
dependency graph/review + Dependabot config, CodeQL default setup
and delegated bypass requests, including toasts, placeholders,
aria labels, empty states and interpolated counts. GitHub
alert/advisory/bypass state and severity values localise through
`securityStateLabel`/`securitySeverityLabel` with unknown values
passing through raw; Dependabot/CodeQL names, ecosystems, CWE ids
and server-returned unavailable notes stay untranslated.

Slice 32 moves the Insights, Packages and Releases tabs onto the same
namespace (`repository.insights.*`, `repository.packages.*`,
`repository.releases.*`, +125 keys, 840 total): Insights pulse/
commit activity/code frequency/contributors/participation/punch card
(day names localised)/traffic/popular content/referrers/fork network;
Packages scope/type/search/summary/empty states, visibility badges,
version state, delete/restore package + version with confirm; Releases
list/detail (draft/pre-release badges, published/created, assets +
downloads), tag comparison and the create/edit dialog (tag/target/
title/notes, draft/pre-release/generate-notes, explicit success/failure
toast pairs replacing the English-derived `${title} failed`), including
toasts, placeholders, aria labels, empty states and interpolated
counts. Server-returned unavailable notes, package types/names, tags,
release names/notes and asset names stay untranslated.

Slice 33 moves Codespaces, Copilot and the GitHub connect dialog onto
the same namespace (`repository.codespaces.*`, `repository.copilot.*`,
`repository.connectDialog.*` — named to avoid the `repository.connect`
nav-label string — +110 keys, 950 total): codespace list/create/machine
picker/secrets, organisation Copilot plan/policies/seats, and the
device-flow connect dialog (one-time code steps, hostname field,
connected/disconnected states), including toasts, placeholders, aria
labels, empty states and interpolated counts. Codespace state, Copilot
plan/policy and secret-name validation messages localise through
`codespaceStateLabel`/`copilotPlanLabel`/`copilotPolicyLabel`/
`codespaceSecretErrorLabel` in the component with unknown values
passing through raw; the shared pure-engine labels stay for server/test
use. Server-returned notes and GitHub/user content stay untranslated.

Slice 34 moves issue relations, PR merge readiness (incl. expandable
check rows) and the PR files diff view onto the same namespace
(`repository.relations.*`, `repository.readiness.*`,
`repository.prFiles.*`, +144 keys, 1094 total): parent/sub-issues with
progress, issue type, linked pull requests/branches, transfer and
convert-to-discussion; merge badges, update branch, auto-merge/merge
queue, required approvals/checks, CODEOWNERS, linked closing issues,
check output/annotations/re-run; split/unified toggle, ignore
whitespace, viewed progress, file filter/tree and
expand/collapse/mark-viewed aria labels, including toasts,
placeholders and interpolated counts. Review-decision, merge-method,
merge-queue-state, check conclusion/status, annotation-level and
file-status values localise through `reviewDecisionLabel`/
`mergeMethodLabel`/`mergeQueueStateLabel`/`checkStateLabel`/
`annotationLevelLabel`/`prFileStatusLabel` with unknown values passing
through raw; server merge-guidance text, check names/output and
GitHub/user content stay untranslated.

Slice 35 moves the code file view and the branches/tags/commits
surfaces onto the same namespace (`repository.code.*`,
`repository.refs.*`, +138 keys, 1232 total): file modes
(preview/code/raw/blame/history), copy raw/permalink/raw-URL,
symbols, GeoJSON/STL/CSV/binary previews, edit/rename/delete commit
dialogs (including localised commit-message seeds); branch
create/rename/delete/compare, branch protection read + edit, commit
list/detail/comments, revert/cherry-pick, tag create/delete,
including toasts, prompts/confirms, placeholders, aria labels,
empty states and interpolated counts. Compare-status and file-status
values localise through `compareStatusLabel`/`prFileStatusLabel`
with unknown values passing through raw; file contents, commit
messages, branch/tag names and server/user content stay
untranslated.

Slice 36 moves global search, the notifications inbox and account
settings onto the same namespace (`repository.globalSearch.*`,
`repository.inbox.*` — named to avoid the `repository.notifications`
nav-label string — and `repository.accountPage.*`, named to avoid the
`repository.account` string; +185 keys, 1417 total): search
types/sorts/syntax-help qualifier descriptions/saved
searches/results paging; notification filters/grouping (date
buckets localised), reason labels, save/done/unsubscribe and
per-repo watch level; SSH/GPG keys, emails + primary-email privacy,
blocked users, Sponsors, social accounts and the tokens/sessions
note, including toasts, placeholders, aria labels, empty states and
interpolated counts. Search-type, qualifier, date-bucket, reason,
watch-level, key-kind and email-visibility values localise
in-component with unknown values passing through raw; saved-search
names, notification subjects, key titles, email addresses and
GitHub/user content stay untranslated.

Slice 37 moves the Projects surfaces onto the same namespace
(`repository.projectsPage.*` — named to avoid the
`repository.projects` nav-label string; +132 keys, 1549 total):
project list scopes/search/state/create, board/table/roadmap detail,
add draft/issue/PR, field management, settings/linked
repositories/workflows/status updates and item cards, including
toasts, placeholders, aria labels, empty states and interpolated
counts. Item-kind, field-type, status-update and board-column labels
localise in-component with unknown values passing through raw;
project/field/option/view names and item titles stay untranslated.

Slice 38 moves the settings/admin surfaces onto the same namespace
(`repository.settingsPage.*` — named to avoid the
`repository.tab.settings` label string; +223 keys, 1772 total):
general/features/merge options, collaborators/invitations/teams,
rulesets, webhooks/deliveries, Actions permissions,
secrets/variables, environments, deploy keys, Pages, moderation and
the danger zone, including toasts, placeholders, aria labels, empty
states and interpolated counts. Permission, visibility, enforcement
and ruleset-rule labels localise in-component with unknown values
passing through raw; repository/collaborator/ruleset/environment/
secret names, URLs and GitHub/user content stay untranslated.

Slice 39 moves the orgs surfaces onto the same namespace
(`repository.orgsPage.*`, +224 keys, 1996 total): org list/detail
tabs, people/teams/outside/invitations, team dialog and team
members/repositories, org settings (profile, member privileges
including the privilege catalogue labels/descriptions, Actions
permissions/allowed patterns/workflow defaults, org
secrets/variables, audit log, SAML state), including toasts,
placeholders, aria labels, empty states and interpolated counts.
Role, permission, privacy, visibility, base-permission and
creation-type labels localise in-component; org/team/member names,
logins, secret/variable names and GitHub/user content stay
untranslated. The SAML summary is composed client-side from
configured state + external-identity count so it localises too.

Residual English chrome remains in repo-detail create dialogs and a
few aria labels, so the parity box stays open, annotated. Each
follow-up is mechanical: add keys in all three locales, swap
literals for `t(...)`.

Slice 40 localises the remaining chrome (`repository.homePage.*`,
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
