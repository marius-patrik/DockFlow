# VS Code parity next21 — settings batch 5 (§28) + colour batch 6 (§29) <!-- req:vscode-settings-batch5-0001 -->

Preserved contract detail (former plan: vscode-settings-batch5.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-settings-batch5-0002 -->

Contract: close the remaining §28/§29 boxes. Three §28 rows <!-- req:vscode-settings-batch5-0003 -->
(`files.encoding`, `files.associations`,
`terminal.integrated.tabs.enabled`) were duplicate unchecked rows for
settings already implemented with live consumers (batches 2–3); ticked
with that annotation, no code change.

Seven new general settings, theme-managed workspace keys (schema in <!-- req:vscode-settings-batch5-0004 -->
`settings.json`, defaults in `settings-defaults.ts`,
`WORKSPACE_SETTING_KEYS` + `THEME_MANAGED_KEYS`), VS Code profile ships
VS Code defaults as layout data. Resolvers in
`packages/client/src/lib/workbench-options/resolve-settings-batch5.ts`; junk resolves
to stock default. Resolved values publish as `data-*` on `<html>`
(batch-4 pattern): debug session, trust prompt, port forwarding,
inline chat and simple dialog surfaces do not exist yet, so those
settings gate nothing yet — present, functional in Settings UI + JSON,
persisted per account/profile, and the resolved value is the contract
those surfaces will read. Parity annotations say exactly this.

<!-- req:vscode-settings-batch5-0005 -->

| Key | Stock/VS Code default |
|---|---|
| `git.openRepositoryInParentFolders` | `never` | <!-- req:vscode-settings-batch5-0009 -->
| `debug.toolBarLocation` | `floating` | <!-- req:vscode-settings-batch5-0010 -->
| `debug.openDebug` | `openOnDebugBreak` | <!-- req:vscode-settings-batch5-0011 -->
| `security.workspace.trust.enabled` | `true` | <!-- req:vscode-settings-batch5-0012 -->
| `remote.autoForwardPorts` | `true` | <!-- req:vscode-settings-batch5-0013 -->
| `inlineChat.enabled` | `true` | <!-- req:vscode-settings-batch5-0014 -->
| `files.simpleDialog.enable` | `false` | <!-- req:vscode-settings-batch5-0015 -->

Seven colour keys get dedicated general vars + `VSCODE_COLOR_MAP` <!-- req:vscode-settings-batch5-0006 -->
entries + registry entries + stock aliases (invisible by default) +
CSS consumers (status-bar state backgrounds via html data attrs,
debug toolbar, testing icons, chart line, high-contrast focus) + exact
Dark Modern/registry values in the VS Code profile colour layer
(`contrastBorder` is null/transparent in normal themes;
`chart.line`/`charts.lines` share `--chart-line`).

Also fixes `.dev/tests/unit/vscode-color-keys.test.ts` stale import <!-- req:vscode-settings-batch5-0007 -->
(`profiles/vscode/color.json` → resourcepack theme JSON).

Verification: `.dev/tests/unit/vscode-settings-batch5.test.ts` + <!-- req:vscode-settings-batch5-0008 -->
colour-keys batch-6 test. Parity 405 → 422 checked / 253 open
(17 boxes: 10 settings + 7 colours).
