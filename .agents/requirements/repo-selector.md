# Repo selector — requirements <!-- req:repo-selector-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Status-bar shell element, kept current with the code. <!-- req:repo-selector-0002 -->

## What it is <!-- req:repo-selector-0003 -->

One dropdown in the status bar (shell element `repo-selector`, movable in <!-- req:repo-selector-0004 -->
shell-layout edit mode, shell-layout v4 migration places it first in the
status bar) that selects the **active repo**: the workspace context Files,
Source Control, GitHub and new Terminal sessions operate on.

## Repo identity contract <!-- req:repo-selector-0005 -->

<!-- req:repo-selector-0006 -->

| Id form | Meaning | Local root |
| --- | --- | --- |
| `local:<name>` | Workspace folder: Dockflow itself or a sibling folder in the projects directory | that folder | <!-- req:repo-selector-0029 -->
| `clone:<owner>/<repo>` | GitHub repo cloned by Dockflow | `data/repos/<owner>/<repo>` | <!-- req:repo-selector-0030 -->
| `github:<owner>/<repo>` | GitHub repo not cloned yet (selection offers clone / open in-app) | — | <!-- req:repo-selector-0031 -->

- Ids are validated server-side against an allowlist of roots (Dockflow <!-- req:repo-selector-0007 -->
  root, its parent projects directory, `data/repos/`); symlink-resolved
  targets must stay inside the allowlisted parent. Client-supplied paths
  are never accepted — only ids.
- `fullName` (`owner/repo`) is derived from the git remote for local/clone <!-- req:repo-selector-0008 -->
  repos when it points at GitHub, and is the GitHub-panel selection.

## Server contract (`repos` tRPC router, `packages/server/src/repos.ts`) <!-- req:repo-selector-0009 -->

- `repos.active` → `{ active: ActiveRepo, recent: ActiveRepo[] }`. <!-- req:repo-selector-0010 -->
  `ActiveRepo = { id, label, fullName: string | null }`. Default is
  `local:dockflow`. Persisted per account in
  `data/active-repo/<userId>.json` (0700 dir) so Files/Git/Terminal
  resolve the same root server-side with no client round-trip; recent
  list (max 8, most recent first) rides the same record.
- `repos.setActive({ id })` → validates + persists + returns the record. <!-- req:repo-selector-0011 -->
  Only `local:`/`clone:` ids are activatable.
- `repos.local` → workspace folders + clones: <!-- req:repo-selector-0012 -->
  `{ id, label, fullName, isGit, kind: 'workspace' | 'clone' }[]`.
- `repos.mine` → **all** of the signed-in user's GitHub repos (full <!-- req:repo-selector-0013 -->
  pagination, owner + collaborator + organisation member, updated-first):
  `{ fullName, private, description, language, stars, updatedAt, cloned }[]`.
- `repos.search({ query })` → public GitHub search (all of GitHub), <!-- req:repo-selector-0014 -->
  stars-sorted, same shape; works unauthenticated when GitHub is not
  connected, authenticated otherwise.
- `repos.clone({ owner, repo })` → clones into `data/repos/<owner>/<repo>` <!-- req:repo-selector-0015 -->
  (token via askpass env only, never argv/URL), activates it, returns the
  active record. Already-cloned is a no-op that activates.

## Active-root resolution <!-- req:repo-selector-0016 -->

`packages/server/src/active-repo.ts` is the single resolver: <!-- req:repo-selector-0017 -->
`activeRepoRoot(userId)` → absolute root for that account (falls back to
the Dockflow root). Consumers:

- **Files** (`files.*`): every procedure resolves paths against the <!-- req:repo-selector-0018 -->
  active root (`workspace-path.ts` functions take an optional root;
  default stays the Dockflow root for Document/PDF/ACP). Env-file and
  `.git/` refusal applies in every root; `data/` + `.postgres-data/`
  refusal applies to the Dockflow root, where they are app internals.
- **Git** (`git.*`): simple-git instance per root (cached by root). <!-- req:repo-selector-0019 -->
- **Terminal**: new PTY sessions spawn with `cwd` = active root. <!-- req:repo-selector-0020 -->
  Existing sessions keep their cwd.
- **GitHub**: the panel/sidebar selection follows `active.fullName`. <!-- req:repo-selector-0021 -->

## Client contract <!-- req:repo-selector-0022 -->

- Zustand store mirrors `activeRepo` (persisted locally for instant <!-- req:repo-selector-0023 -->
  label); `repos.active` reconciles on load.
- Switching invalidates Files + Git queries and toasts the new context; <!-- req:repo-selector-0024 -->
  open editor tabs keep their paths (they re-read against the new root).
- Selecting an uncloned GitHub repo offers **Clone & open** (clone, <!-- req:repo-selector-0025 -->
  activate, open Files) and **Open in GitHub tab** (in-app, no external
  site). External github.com links stay an explicit context-menu action.

## Known limits (positive scope) <!-- req:repo-selector-0026 -->

- File watcher broadcasts Dockflow-root changes; other roots refresh on <!-- req:repo-selector-0027 -->
  query invalidation / panel focus.
- Document/PDF/ACP stay rooted at Dockflow until they adopt <!-- req:repo-selector-0028 -->
  `activeRepoRoot` the same way.
