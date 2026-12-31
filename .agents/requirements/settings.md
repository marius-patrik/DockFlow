# Preferences (settings) — panel requirements <!-- req:settings-0001 -->

Status: done (PRD §5.23, §4). Panel id `settings`, user-visible name <!-- req:settings-0002 -->
Preferences, component `plugins/preferences/components/SettingsPanel.tsx`. Appearance
owns every appearance setting; Preferences owns everything else.

## Purpose <!-- req:settings-0003 -->

The one place every non-appearance preference is edited: a <!-- req:settings-0004 -->
schema-driven form system that makes Dockflow ultracustomizable
through general mechanisms, identical for every profile and user.

## Behaviour <!-- req:settings-0005 -->

- Sections today: general, labs, editor, workspace, terminal, <!-- req:settings-0006 -->
  browser, agent, document, diagram, database, keychain, clipboard,
  music and video, plus keybindings, context-menu, host-access,
  remote-servers, language-servers, history and JSON views.
- The form renders from the `settings.yaml` schema with a custom <!-- req:settings-0007 -->
  renderer, in-panel section navigation, search, modified indicators
  and per-key reset; sections load lazily so the panel opens
  instantly.
- Values apply live across the shell; profile layers supply defaults <!-- req:settings-0008 -->
  and the user's choices override them. Switching profiles restores
  each profile's own settings.
- Keybindings are rebindable with when-clauses; the context-menu <!-- req:settings-0009 -->
  editor customises menus per target type; the JSON view edits the
  same record the form edits.
- Tools live in the global toolbar, menus and omnibar contributions <!-- req:settings-0010 -->
  (preference search included); the panel body stays content-focused,
  with no secondary header: profile scope and app version register
  as status-bar contributions. Nav, search and content columns are
  left-aligned at a capped measure; scrolling is the canonical
  native edge scrollbar (stable gutter), and editor rows wrap
  instead of clipping horizontally.

## API / data <!-- req:settings-0011 -->

- tRPC router `settings` (`packages/server/src/settings.ts`): `get`/`save` <!-- req:settings-0012 -->
  over the per-account `user_settings` record, session-gated,
  256 KB bound, optimistic concurrency via `baseUpdatedAt`.
- The client stores flat dotted key/value JSON; the server treats it <!-- req:settings-0013 -->
  as an opaque object, stripping server-protected keys (revealing
  app-internal database tables stays machine-owner-only).
- Saves ride the revisioned save queue (single-flight, coalescing, <!-- req:settings-0014 -->
  account-epoch guards); a localStorage mirror keeps the newer copy
  winning on sign-in. Procedures auto-project as MCP tools.
- Non-schema extras ride the same record by design <!-- req:settings-0015 -->
  (`general.pinnedPanels`, `general.shellLayout`,
  `general.contextMenu`, `keybindings.overrides`,
  `appearance.themeVars`, `appearance.profileState`, icon mappings).

## Configuration <!-- req:settings-0016 -->

- `settings.yaml` at the repo root is the schema: sections, fields, <!-- req:settings-0017 -->
  labels, descriptions and defaults. Adding a preference means adding
  a schema field plus its live consumer in the same change.
- Settings scope per profile through the stacking profile system; <!-- req:settings-0018 -->
  the schema itself is profile-independent.

## Invariants <!-- req:settings-0019 -->

- The Appearance/Preferences partition is total and disjoint <!-- req:settings-0020 -->
  (`packages/client/src/lib/settings-surface.ts`, gate-tested): no setting appears
  in both panels.
- Every schema key has a live consumer; a setting that changes <!-- req:settings-0021 -->
  nothing is a bug, and one token applies identically on every
  surface it governs.
- No profile or person special cases: a profile look is data <!-- req:settings-0022 -->
  (layers and defaults), never a branch in this panel.
- A stale-base save conflicts honestly instead of overwriting a <!-- req:settings-0023 -->
  newer record.

## Verification <!-- req:settings-0024 -->

- `.dev/scripts/settings-dead-keys.ts` checks every key has a consumer; <!-- req:settings-0025 -->
  unit tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console; <!-- req:settings-0026 -->
  UI changes carry screenshots.

## Links <!-- req:settings-0027 -->

- PRD §4, §5.23: [`../../PRD.md`](../PRD.md) <!-- req:settings-0028 -->
- Plans: [`../plans/settings-cleanup.md`](../plans/settings-cleanup.md), <!-- req:settings-0029 -->
  [`../plans/settings-per-profile.md`](../plans/settings-per-profile.md)
- Decisions: [`../decisions/0019-settings-schema-custom-renderer.md`](../decisions/0019-settings-schema-custom-renderer.md), <!-- req:settings-0030 -->
  [`../decisions/0024-stacking-themes-profiles.md`](../decisions/0024-stacking-themes-profiles.md),
  [`../decisions/0027-async-ownership-save-queue-account-epoch.md`](../decisions/0027-async-ownership-save-queue-account-epoch.md)
- Sibling contracts: [`appearance.md`](appearance.md), <!-- req:settings-0031 -->
  [`layout.md`](layout.md)
