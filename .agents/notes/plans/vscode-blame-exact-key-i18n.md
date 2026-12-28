# VS Code git blame: exact setting key + i18n (§28/§11 follow-up)

Stacked originally on `agent/vscode-next20` (383 checked); that stack
landed into `dev` (405 checked / 270 open) with blame already present
under the non-VS-Code key `git.blameEditorDecorationEnabled` and
English-only relative ages (`2h ago`, `Not committed yet`). This slice
rebases the remaining delta onto current `dev`:

- Rename the setting to the exact VS Code key
  `git.blame.editorDecoration.enabled` everywhere it is declared or
  read (schema, defaults, workspace keys, theme-managed keys,
  EditorPanel, CSS comment, tests). Stock default stays `false`
  (no behaviour change for existing profiles; the VS Code profile
  layer sets it when that profile is present).
- `formatBlameDecoration(blame, nowSeconds, locale, uncommittedLabel)`
  formats the age with `Intl.RelativeTimeFormat` in the app language
  and takes the uncommitted label from i18n
  (`editorBlameUncommitted`, EN/CS/SK). Defaults keep the previous
  English text for callers that pass nothing.
- EditorPanel passes `i18n.language` + the translated label and
  re-renders the decoration on language change.

No profile special cases, no new dependencies. Parity §28 box was
already checked; its annotation is corrected to the exact key.
Counts unchanged: 405 checked / 270 open.

Verification: `tests/unit/vscode-settings-longtail-3.test.ts`
(formatter EN/CS/SK, exact-key contract), i18n parity test, Biome
error-level on touched files, bun-build syntax on touched modules.
Full `tsc --noEmit` OOM-killed under parallel VM load in the stacked
attempt (exit 137, no diagnostics); CI `bun run verify` is the gate.
