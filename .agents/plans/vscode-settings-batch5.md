# VS Code parity next21 — settings batch 5 (§28) + colour batch 6 (§29)

Contract: close the remaining §28/§29 boxes. Three §28 rows
(`files.encoding`, `files.associations`,
`terminal.integrated.tabs.enabled`) were duplicate unchecked rows for
settings already implemented with live consumers (batches 2–3); ticked
with that annotation, no code change.

Seven new general settings, theme-managed workspace keys (schema in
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

| Key | Stock/VS Code default |
|---|---|
| `git.openRepositoryInParentFolders` | `never` |
| `debug.toolBarLocation` | `floating` |
| `debug.openDebug` | `openOnDebugBreak` |
| `security.workspace.trust.enabled` | `true` |
| `remote.autoForwardPorts` | `true` |
| `inlineChat.enabled` | `true` |
| `files.simpleDialog.enable` | `false` |

Seven colour keys get dedicated general vars + `VSCODE_COLOR_MAP`
entries + registry entries + stock aliases (invisible by default) +
CSS consumers (status-bar state backgrounds via html data attrs,
debug toolbar, testing icons, chart line, high-contrast focus) + exact
Dark Modern/registry values in the VS Code profile colour layer
(`contrastBorder` is null/transparent in normal themes;
`chart.line`/`charts.lines` share `--chart-line`).

Also fixes `.dev/tests/unit/vscode-color-keys.test.ts` stale import
(`profiles/vscode/color.json` → resourcepack theme JSON).

Verification: `.dev/tests/unit/vscode-settings-batch5.test.ts` +
colour-keys batch-6 test. Parity 405 → 422 checked / 253 open
(17 boxes: 10 settings + 7 colours).
