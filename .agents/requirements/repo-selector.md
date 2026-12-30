# Repo selector — requirements

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Status-bar shell element, kept current with the code.

## What it is

One dropdown in the status bar (shell element `repo-selector`, movable in
shell-layout edit mode, shell-layout v4 migration places it first in the
status bar) that selects the **active repo**: the workspace context Files,
Source Control, GitHub and new Terminal sessions operate on.

## Repo identity contract

| Id form | Meaning | Local root |
| --- | --- | --- |
| `local:<name>` | Workspace folder: Dockflow itself or a sibling folder in the projects directory | that folder |
| `clone:<owner>/<repo>` | GitHub repo cloned by Dockflow | `data/repos/<owner>/<repo>` |
| `github:<owner>/<repo>` | GitHub repo not cloned yet (selection offers clone / open in-app) | — |

- Ids are validated server-side against an allowlist of roots (Dockflow
  root, its parent projects directory, `data/repos/`); symlink-resolved
  targets must stay inside the allowlisted parent. Client-supplied paths
  are never accepted — only ids.
- `fullName` (`owner/repo`) is derived from the git remote for local/clone
  repos when it points at GitHub, and is the GitHub-panel selection.

## Server contract (`repos` tRPC router, `packages/server/src/repos.ts`)

- `repos.active` → `{ active: ActiveRepo, recent: ActiveRepo[] }`.
  `ActiveRepo = { id, label, fullName: string | null }`. Default is
  `local:dockflow`. Persisted per account in
  `data/active-repo/<userId>.json` (0700 dir) so Files/Git/Terminal
  resolve the same root server-side with no client round-trip; recent
  list (max 8, most recent first) rides the same record.
- `repos.setActive({ id })` → validates + persists + returns the record.
  Only `local:`/`clone:` ids are activatable.
- `repos.local` → workspace folders + clones:
  `{ id, label, fullName, isGit, kind: 'workspace' | 'clone' }[]`.
- `repos.mine` → **all** of the signed-in user's GitHub repos (full
  pagination, owner + collaborator + organisation member, updated-first):
  `{ fullName, private, description, language, stars, updatedAt, cloned }[]`.
- `repos.search({ query })` → public GitHub search (all of GitHub),
  stars-sorted, same shape; works unauthenticated when GitHub is not
  connected, authenticated otherwise.
- `repos.clone({ owner, repo })` → clones into `data/repos/<owner>/<repo>`
  (token via askpass env only, never argv/URL), activates it, returns the
  active record. Already-cloned is a no-op that activates.

## Active-root resolution

`packages/server/src/active-repo.ts` is the single resolver:
`activeRepoRoot(userId)` → absolute root for that account (falls back to
the Dockflow root). Consumers:

- **Files** (`files.*`): every procedure resolves paths against the
  active root (`workspace-path.ts` functions take an optional root;
  default stays the Dockflow root for Document/PDF/ACP). Env-file and
  `.git/` refusal applies in every root; `data/` + `.postgres-data/`
  refusal applies to the Dockflow root, where they are app internals.
- **Git** (`git.*`): simple-git instance per root (cached by root).
- **Terminal**: new PTY sessions spawn with `cwd` = active root.
  Existing sessions keep their cwd.
- **GitHub**: the panel/sidebar selection follows `active.fullName`.

## Client contract

- Zustand store mirrors `activeRepo` (persisted locally for instant
  label); `repos.active` reconciles on load.
- Switching invalidates Files + Git queries and toasts the new context;
  open editor tabs keep their paths (they re-read against the new root).
- Selecting an uncloned GitHub repo offers **Clone & open** (clone,
  activate, open Files) and **Open in GitHub tab** (in-app, no external
  site). External github.com links stay an explicit context-menu action.

## Known limits (positive scope)

- File watcher broadcasts Dockflow-root changes; other roots refresh on
  query invalidation / panel focus.
- Document/PDF/ACP stay rooted at Dockflow until they adopt
  `activeRepoRoot` the same way.
