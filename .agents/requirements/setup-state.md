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
  stale-base conflict (returned as data, surfaced as a local
  conflict error — never a 409) maps to conflict, other failures
  to offline.
  Browser online/offline events feed the same store. Shell-layout v6
  migration appends it once.

## Verification <!-- req:setup-state-0012 -->

`.dev/scripts/setup-status-smoke.ts` exercises the pure item builders <!-- req:setup-state-0013 -->
(signed-out, all-ok, attention counting). Headless: empty workspace
shows the checklist; status bar shows both elements.

## Setup surface and panel menu — design and theme-var contract <!-- req:setup-state-0014 -->

Surfaces: `SetupChecklist` (welcome surface, Help centre, and the <!-- req:setup-state-0015 -->
Setup dialog from `SetupStatusElement`; one shared component, dialog
chrome matches it) and the panel menu (the pinned-list sidebar
element, `PinnedListElement` in `shell-elements.tsx` — the Explorer /
Source Control / Repository / … rows). Status: implemented in code
(component + registered vars below); live-view polish acceptance is
not claimed here.

Every painted dimension/colour is a theme var with a stock default, <!-- req:setup-state-0016 -->
registered in the theme registry (`packages/lib/src/theme-registry/`,
groups `Setup` and `Panel menu`) so the theme editor exposes it and
profile layers can pin it as data. No profile special-case components
or branches. Defaults chain into the palette (`--card`, `--primary`,
`--accent`, `--border`, `--muted-foreground`, `--highlight-*`,
`--shadow-*`) so every theme/profile recolours both surfaces. The
root rem renders at 14px, so rem values land smaller than named —
size vars are set for the measured px.

Setup vars (registered default, dark = light unless noted): <!-- req:setup-state-0017 -->

<!-- req:setup-state-0018 -->

| Var | Default |
| --- | --- |
| `--setup-width` | `36rem` | <!-- req:setup-state-0031 -->
| `--setup-radius` | `var(--radius-xl)` | <!-- req:setup-state-0032 -->
| `--setup-padding` | `0px` | <!-- req:setup-state-0033 -->
| `--setup-gap` | `1.25rem` | <!-- req:setup-state-0034 -->
| `--setup-background` | `transparent` | <!-- req:setup-state-0035 -->
| `--setup-border` | `transparent` | <!-- req:setup-state-0036 -->
| `--setup-shadow` | `none` | <!-- req:setup-state-0037 -->
| `--setup-title-size` | `1.375rem` | <!-- req:setup-state-0038 -->
| `--setup-label-size` | `1.125rem` | <!-- req:setup-state-0039 -->
| `--setup-hint-size` | `1rem` | <!-- req:setup-state-0040 -->
| `--setup-hint-foreground` | `color-mix(in oklch, var(--foreground) 80%, transparent)` | <!-- req:setup-state-0041 -->
| `--setup-progress-height` | `0.375rem` | <!-- req:setup-state-0042 -->
| `--setup-progress-background` | `var(--muted)` | <!-- req:setup-state-0043 -->
| `--setup-progress-fill` | `var(--primary)` | <!-- req:setup-state-0044 -->
| `--setup-row-radius` | `var(--radius-lg)` | <!-- req:setup-state-0045 -->
| `--setup-row-padding-x` | `0.875rem` | <!-- req:setup-state-0046 -->
| `--setup-row-padding-y` | `1rem` | <!-- req:setup-state-0047 -->
| `--setup-row-gap` | `0.875rem` | <!-- req:setup-state-0048 -->
| `--setup-row-hover-background` | `var(--accent)` | <!-- req:setup-state-0049 -->
| `--setup-row-next-background` | `transparent` | <!-- req:setup-state-0050 -->
| `--setup-row-next-border` | `transparent` | <!-- req:setup-state-0051 -->
| `--setup-chip-size` | `2.25rem` | <!-- req:setup-state-0052 -->
| `--setup-chip-radius` | `999px` | <!-- req:setup-state-0053 -->
| `--setup-chip-background` | `var(--muted)` | <!-- req:setup-state-0054 -->
| `--setup-chip-foreground` | `color-mix(in oklch, var(--foreground) 85%, transparent)` | <!-- req:setup-state-0055 -->
| `--setup-chip-done-background` | `var(--primary)` | <!-- req:setup-state-0056 -->
| `--setup-chip-done-foreground` | `var(--primary-foreground)` | <!-- req:setup-state-0057 -->

Panel-menu vars (registered default, dark = light): <!-- req:setup-state-0019 -->

<!-- req:setup-state-0020 -->

| Var | Default |
| --- | --- |
| `--panel-menu-row-height` | `var(--density-row-height)` | <!-- req:setup-state-0058 -->
| `--panel-menu-row-gap` | `2px` | <!-- req:setup-state-0059 -->
| `--panel-menu-row-radius` | `var(--radius-md)` | <!-- req:setup-state-0060 -->
| `--panel-menu-row-padding-x` | `0.5rem` | <!-- req:setup-state-0061 -->
| `--panel-menu-font-size` | `0.8125rem` | <!-- req:setup-state-0062 -->
| `--panel-menu-hover-background` | `color-mix(in oklch, var(--highlight-color) 10%, transparent)` | <!-- req:setup-state-0063 -->
| `--panel-menu-active-background` | `var(--highlight-fill)` | <!-- req:setup-state-0064 -->
| `--panel-menu-active-foreground` | `var(--highlight-foreground)` | <!-- req:setup-state-0065 -->
| `--panel-menu-active-indicator` | `transparent` | <!-- req:setup-state-0066 -->
| `--panel-menu-badge-background` | `var(--primary)` | <!-- req:setup-state-0067 -->
| `--panel-menu-badge-foreground` | `var(--primary-foreground)` | <!-- req:setup-state-0068 -->

Panel-menu icons resolve through the three shared icon-size tokens <!-- req:setup-state-0021 -->
([appearance.md](appearance.md)); there is no panel-menu icon-size
var.

Design: Setup is one flat list, no card-in-dialog. The dialog adds <!-- req:setup-state-0022 -->
only its surface and padding (its title is screen-reader-only; the
checklist heading is the one visible title). Header is title + "n of
5" and a thin progress line. Steps are single-line rows (plain icon,
short label, chevron) with per-step icon chips and a done state
(check chip); only the first unfinished step carries the "Next" pill,
a semibold label and the only one-line hint text. Server detail
paragraphs are not repeated in the dialog — attention items the steps
do not cover get one quiet line of labels. Footer carries dismiss.
Readable type: the registered defaults above render at 19.25px
title (`1.375rem`), 15.75px labels (`1.125rem`) and 14px hint
(`1rem`) at the 14px root rem — measured ≈19/16/14px — at 1.5
line-height in `--setup-hint-foreground` (80% foreground mix, not
muted), short hints, generous row padding. (The plan's final
flat-list text named 18/15/14px and a 30rem width; the registry
ships 36rem and the sizes above. Reconciling the registry to
18/15/14px/30rem or explicitly accepting the registered values is
live acceptance in issue #1593 — do not silently re-pin either
side.) Flat/spacious defaults live in the `--setup-*` vars (transparent background/border, no
shadow/padding), so a profile can still pin a card look as data.

Panel menu: compact rows (density-chained height), icon + truncating <!-- req:setup-state-0023 -->
label, active row = accent/highlight surface + indicator bar + medium
weight, hover surface, count badge as a pill, open-but-inactive dot.
Collapsed rail keeps icon-only centring (existing index.css contract).

Verification: unit tests for theme-registry coverage of these vars; <!-- req:setup-state-0024 -->
theme-var usage index regenerated when vars change; headless
screenshot of the welcome setup card, sidebar panel menu and Setup
dialog.

## Import / migrate (plan-converted 2026-12-30) <!-- req:setup-state-0025 -->

Converted from former plan `import-migrate.md` (implemented). <!-- req:setup-state-0026 -->
Contract for the welcome-surface import card
(`packages/client/src/components/ImportMigrateCard.tsx`, mounted in
`EmptyWorkspace` beside the sample-workspace card and setup
checklist).

- [x] VS Code settings: a `settings.json`/`settings.jsonc` file is <!-- req:setup-state-0027 -->
  parsed as JSONC (comments and trailing commas tolerated) by
  `parseVscodeSettings` (`packages/client/src/lib/import-migrate/`).
  Keys with a Dockflow equivalent map to a settings patch; every
  other key is reported as skipped with a reason, never silently
  dropped. `workbench.colorCustomizations` converts through
  `VSCODE_COLOR_MAP` into `appearance.themeVars` for the active
  light/dark mode; `workbench.colorTheme` is reported skipped (a
  name alone carries no colours — import the theme file instead).
- [x] VS Code theme: a theme JSON document (`colors: {...}`) <!-- req:setup-state-0028 -->
  converts through `profileFromFiles`/`vscodeThemeProfile` into a
  colour-only user profile, added to
  `appearance.profileState.userProfiles` (same store the profile
  editor import writes).
- [x] Browser bookmarks: a Netscape bookmark HTML export <!-- req:setup-state-0029 -->
  (Chrome/Firefox/Safari) or a Chrome `Bookmarks` JSON file parses
  (`parseBrowserBookmarks`) into `{url, title, folder}` entries; only
  `http:`/`https:` URLs import, duplicates within the file collapse,
  folder paths join with `/`. Apply writes through
  `browser.bookmarks.add` (server dedupes by URL); bookmarks require
  a signed-in account, preview does not.
- [x] Preview + undo (both flows): nothing applies on file pick. The <!-- req:setup-state-0030 -->
  card shows a preview first — mapped settings as
  `key: current -> imported` plus the skipped list, or bookmark
  counts (new vs already present, checked against
  `browser.bookmarks.list` when signed in) with a sample. Apply is an
  explicit button. After applying, Undo restores the exact prior
  settings values (including unset), removes an imported theme
  profile (restoring any profile it replaced), or deletes exactly
  the bookmark rows the import created (pre-existing rows are never
  touched).
