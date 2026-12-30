# Preferences (settings) — panel requirements

Status: done (PRD §5.23, §4). Panel id `settings`, user-visible name
Preferences, component `plugins/preferences/components/SettingsPanel.tsx`. Appearance
owns every appearance setting; Preferences owns everything else.

## Purpose

The one place every non-appearance preference is edited: a
schema-driven form system that makes Dockflow ultracustomizable
through general mechanisms, identical for every profile and user.

## Behaviour

- Sections today: general, labs, editor, workspace, terminal,
  browser, agent, document, diagram, database, keychain, clipboard,
  music and video, plus keybindings, context-menu, host-access,
  remote-servers, language-servers, history and JSON views.
- The form renders from the `settings.yaml` schema with a custom
  renderer, in-panel section navigation, search, modified indicators
  and per-key reset; sections load lazily so the panel opens
  instantly.
- Values apply live across the shell; profile layers supply defaults
  and the user's choices override them. Switching profiles restores
  each profile's own settings.
- Keybindings are rebindable with when-clauses; the context-menu
  editor customises menus per target type; the JSON view edits the
  same record the form edits.
- Tools live in the global toolbar, menus and omnibar contributions
  (preference search included); the panel body stays content-focused,
  with no secondary header: profile scope and app version register
  as status-bar contributions. Nav, search and content columns are
  left-aligned at a capped measure; scrolling is the canonical
  native edge scrollbar (stable gutter), and editor rows wrap
  instead of clipping horizontally.

## API / data

- tRPC router `settings` (`packages/server/src/settings.ts`): `get`/`save`
  over the per-account `user_settings` record, session-gated,
  256 KB bound, optimistic concurrency via `baseUpdatedAt`.
- The client stores flat dotted key/value JSON; the server treats it
  as an opaque object, stripping server-protected keys (revealing
  app-internal database tables stays machine-owner-only).
- Saves ride the revisioned save queue (single-flight, coalescing,
  account-epoch guards); a localStorage mirror keeps the newer copy
  winning on sign-in. Procedures auto-project as MCP tools.
- Non-schema extras ride the same record by design
  (`general.pinnedPanels`, `general.shellLayout`,
  `general.contextMenu`, `keybindings.overrides`,
  `appearance.themeVars`, `appearance.profileState`, icon mappings).

## Configuration

- `settings.yaml` at the repo root is the schema: sections, fields,
  labels, descriptions and defaults. Adding a preference means adding
  a schema field plus its live consumer in the same change.
- Settings scope per profile through the stacking profile system;
  the schema itself is profile-independent.

## Invariants

- The Appearance/Preferences partition is total and disjoint
  (`packages/client/src/lib/settings-surface.ts`, gate-tested): no setting appears
  in both panels.
- Every schema key has a live consumer; a setting that changes
  nothing is a bug, and one token applies identically on every
  surface it governs.
- No profile or person special cases: a profile look is data
  (layers and defaults), never a branch in this panel.
- A stale-base save conflicts honestly instead of overwriting a
  newer record.

## Verification

- `.dev/scripts/settings-dead-keys.ts` checks every key has a consumer;
  unit tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console;
  UI changes carry screenshots.

## Links

- PRD §4, §5.23: [`../../PRD.md`](../../PRD.md)
- Plans: [`../plans/settings-cleanup.md`](../plans/settings-cleanup.md),
  [`../plans/settings-per-profile.md`](../plans/settings-per-profile.md)
- Decisions: [`../decisions/0019-settings-schema-custom-renderer.md`](../decisions/0019-settings-schema-custom-renderer.md),
  [`../decisions/0024-stacking-themes-profiles.md`](../decisions/0024-stacking-themes-profiles.md),
  [`../decisions/0027-async-ownership-save-queue-account-epoch.md`](../decisions/0027-async-ownership-save-queue-account-epoch.md)
- Sibling contracts: [`appearance.md`](appearance.md),
  [`layout.md`](layout.md)
