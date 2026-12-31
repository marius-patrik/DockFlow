# Setup state + sync status (IMPROVEMENTS P0 #1, #2 element) <!-- req:setup-state-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Setup checklist, setup-status and sync-status shell elements. Backup/restore and production serving remain open in [improvements.md](improvements.md). <!-- req:setup-state-0002 -->

## Contract: `setup.status` <!-- req:setup-state-0003 -->

Public tRPC query (session optional; signed-out is a row, not an error). <!-- req:setup-state-0004 -->
Returns `{ items, attention }` where each item is:

<!-- req:setup-state-0005 -->

```ts
{
  id: 'account' | 'github' | 'chat' | 'browser' | 'vault' | 'backup' | 'providers',
  label: string,
  state: 'ok' | 'attention' | 'unknown',
  detail: string,               // plain-language, no secrets, no env values
  action: { kind: 'sign-in' } | { kind: 'panel', panel: PanelId } | null,
}
```

`attention` counts items whose state is `attention`. Server checks, in <!-- req:setup-state-0006 -->
order: session present; GitHub device-flow connection row (or linked
GitHub account); LiteLLM gateway reachable (`fetchGatewayModels`, 1.5 s
cap) and a provider key present in server env (presence only, names
from `.dev/ops/litellm/config.yaml`); Scramjet assets present on disk
(`packages/client/assets/scramjet/sw.js` + `inject.js`); keychain vault row for the
account; newest file under `data/backups/` (mtime) when present;
social providers configured (`configuredProviders`).

Every check degrades to `unknown` on error — setup status never throws <!-- req:setup-state-0007 -->
and never blocks the shell. Query is cheap and cacheable (client
staleTime 30 s).

## Surfaces <!-- req:setup-state-0008 -->

- Empty workspace renders `SetupChecklist` (one-click fix per row: <!-- req:setup-state-0009 -->
  sign-in dialog or the owning panel) under the existing actions.
- `setup-status` shell element (status bar by default, movable): <!-- req:setup-state-0010 -->
  badge = attention count; click opens the same checklist in a dialog.
  Shell-layout v5 migration appends it once to saved layouts.
- `sync-status` shell element (status bar by default, movable): <!-- req:setup-state-0011 -->
  saved / syncing / offline / conflict from `packages/client/src/lib/sync-status.ts`.
  Layout + settings save queues report start/success/failure; a
  `CONFLICT` tRPC error maps to conflict, other failures to offline.
  Browser online/offline events feed the same store. Shell-layout v6
  migration appends it once.

## Verification <!-- req:setup-state-0012 -->

`.dev/scripts/setup-status-smoke.ts` exercises the pure item builders <!-- req:setup-state-0013 -->
(signed-out, all-ok, attention counting). Headless: empty workspace
shows the checklist; status bar shows both elements.

## Import / migrate (plan-converted 2026-12-30) <!-- req:setup-state-0014 -->

Converted from `.agents/plans/import-migrate.md` (implemented). <!-- req:setup-state-0015 -->
Contract for the welcome-surface import card
(`packages/client/src/components/ImportMigrateCard.tsx`, mounted in
`EmptyWorkspace` beside the sample-workspace card and setup
checklist).

- [x] VS Code settings: a `settings.json`/`settings.jsonc` file is <!-- req:setup-state-0016 -->
  parsed as JSONC (comments and trailing commas tolerated) by
  `parseVscodeSettings` (`packages/client/src/lib/import-migrate/`).
  Keys with a Dockflow equivalent map to a settings patch; every
  other key is reported as skipped with a reason, never silently
  dropped. `workbench.colorCustomizations` converts through
  `VSCODE_COLOR_MAP` into `appearance.themeVars` for the active
  light/dark mode; `workbench.colorTheme` is reported skipped (a
  name alone carries no colours — import the theme file instead).
- [x] VS Code theme: a theme JSON document (`colors: {...}`) <!-- req:setup-state-0017 -->
  converts through `profileFromFiles`/`vscodeThemeProfile` into a
  colour-only user profile, added to
  `appearance.profileState.userProfiles` (same store the profile
  editor import writes).
- [x] Browser bookmarks: a Netscape bookmark HTML export <!-- req:setup-state-0018 -->
  (Chrome/Firefox/Safari) or a Chrome `Bookmarks` JSON file parses
  (`parseBrowserBookmarks`) into `{url, title, folder}` entries; only
  `http:`/`https:` URLs import, duplicates within the file collapse,
  folder paths join with `/`. Apply writes through
  `browser.bookmarks.add` (server dedupes by URL); bookmarks require
  a signed-in account, preview does not.
- [x] Preview + undo (both flows): nothing applies on file pick. The <!-- req:setup-state-0019 -->
  card shows a preview first — mapped settings as
  `key: current -> imported` plus the skipped list, or bookmark
  counts (new vs already present, checked against
  `browser.bookmarks.list` when signed in) with a sample. Apply is an
  explicit button. After applying, Undo restores the exact prior
  settings values (including unset), removes an imported theme
  profile (restoring any profile it replaced), or deletes exactly
  the bookmark rows the import created (pre-existing rows are never
  touched).
