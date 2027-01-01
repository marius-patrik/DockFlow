# VS Code parity — settings batch 4 (§28) <!-- req:vscode-settings-batch4-0001 -->

Preserved contract detail (former plan: vscode-settings-batch4.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-settings-batch4-0002 -->

Contract for six more §28 settings keys, as general settings usable by <!-- req:vscode-settings-batch4-0003 -->
every profile. No new dependencies, no profile special cases: the VS
Code profile ships VS Code's own defaults as layout-layer data.
Stacked on `agent/vscode-next18` (colour keys batch 5, 370 checked /
281 open).

<!-- req:vscode-settings-batch4-0004 -->

| Key | Type | Stock default | VS Code profile |
|---|---|---|---|
| `files.watcherExclude` | text (comma-separated globs) | `""` | `**/.git/objects/**,**/.git/subtree-cache/**,**/node_modules/*/**` | <!-- req:vscode-settings-batch4-0014 -->
| `workbench.welcomePage.walkthroughs.openOnInstall` | boolean | `true` | `true` | <!-- req:vscode-settings-batch4-0015 -->
| `telemetry.telemetryLevel` | select `off`/`error`/`crash`/`all` | `off` | `all` (VS Code default) | <!-- req:vscode-settings-batch4-0016 -->
| `update.channel` | select `none`/`stable`/`insider` | `stable` | `stable` | <!-- req:vscode-settings-batch4-0017 -->
| `extensions.autoUpdate` | select `true`/`false`/`onlyEnabledExtensions` | `true` | `true` | <!-- req:vscode-settings-batch4-0018 -->
| `extensions.ignoreRecommendations` | boolean | `false` | `false` | <!-- req:vscode-settings-batch4-0019 -->

All six are theme-managed workspace setting keys (schema field in <!-- req:vscode-settings-batch4-0005 -->
`settings.json`, default in `settings-defaults.ts`, listed in
`WORKSPACE_SETTING_KEYS` + `THEME_MANAGED_KEYS`). Engines live in
`packages/client/src/lib/workbench-options/resolve-settings-batch4.ts`; junk resolves
to the stock default, never throws. Settings labels follow the
existing plain-label convention of batches 2–3 (schema metadata, not
i18n strings), so no locale keys change.

## Behaviour <!-- req:vscode-settings-batch4-0006 -->

- **Watcher exclude**: the live file-watch client (`packages/client/src/lib/watch.ts`) <!-- req:vscode-settings-batch4-0007 -->
  drops change paths matching the globs (same glob engine as
  `files.exclude`) and only invalidates file-tree/git queries when at
  least one reported path survives; frames without a path list still
  invalidate (back-compat). Stock empty = current behaviour (the
  server watcher already skips `node_modules`/`.git`/etc. globally).
- **Walkthroughs on install**: `EmptyWorkspace` first-run welcome <!-- req:vscode-settings-batch4-0008 -->
  shows the onboarding profile picker + setup checklist only while
  this is on; off leaves the plain welcome actions + watermark.
  Returning users (launchpad) are unaffected either way.
- **Telemetry level / update channel / extensions auto-update / <!-- req:vscode-settings-batch4-0009 -->
  ignore recommendations**: resolved and published as
  `data-telemetry-level`, `data-update-channel`,
  `data-extensions-auto-update` and
  `data-extensions-ignore-recommendations` on `<html>`, with a pure
  `telemetryAllows(level, kind)` predicate for future senders.
  Dockflow currently sends no telemetry, ships no self-updater and
  has no extension host, so these levels gate nothing yet — the
  setting is present, functional in Settings UI + JSON, persisted
  per account/profile, and the resolved value is the contract those
  systems will read. Parity annotations say exactly this.

## Left open (§28) <!-- req:vscode-settings-batch4-0010 -->

`workbench.productIconTheme` (product icons already resolve through <!-- req:vscode-settings-batch4-0011 -->
the ui-icons layer; a second name key would duplicate it),
`git.blame.editorDecoration.enabled` and
`git.openRepositoryInParentFolders` (need editor blame decoration /
repo-discovery plumbing), `debug.*` (no debug surface),
`security.workspace.trust.enabled` (no trust prompt — not faked),
`remote.autoForwardPorts` (no port forwarding),
`inlineChat.enabled` (no inline chat), `files.simpleDialog.enable`
(no simple file dialog). Each stays open until its surface exists.

## Verification <!-- req:vscode-settings-batch4-0012 -->

Unit tests `.dev/tests/unit/vscode-settings-batch4.test.ts`: resolvers, <!-- req:vscode-settings-batch4-0013 -->
telemetry predicate, watcher path filtering, walkthrough gate
predicate, schema/defaults/theme-managed contract for all six keys.
i18n parity test, Biome format on touched files, bun-build syntax on
touched modules. Parity 370 → 376 checked / 275 open (6 boxes).
