# VS Code slice 9 remainder — keybindings.json schema + editor <!-- req:vscode-keybindings-json-0001 -->

Preserved contract detail (former plan: vscode-keybindings-json.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-keybindings-json-0002 -->

Contract for editing keybindings as a VS Code-format `keybindings.json` <!-- req:vscode-keybindings-json-0003 -->
document (parity §16). General customisation: every profile/user keymap
uses it; no profile special cases, no new dependencies.

## Document format <!-- req:vscode-keybindings-json-0004 -->

A JSONC array (comments and trailing commas accepted, as in VS Code) of <!-- req:vscode-keybindings-json-0005 -->
entries:

<!-- req:vscode-keybindings-json-0006 -->

```jsonc
[
  { "key": "ctrl+shift+p", "command": "workbench.action.showCommands" },
  { "key": "ctrl+k ctrl+s", "command": "workbench.action.openGlobalKeybindings" },
  { "key": "ctrl+b", "command": "-workbench.action.toggleSidebarVisibility" },
  { "key": "ctrl+enter", "command": "chat.send", "when": "inputFocus" }
]
```

- `key`: `+`-joined modifiers (`ctrl`/`cmd`/`meta`/`win` all map to <!-- req:vscode-keybindings-json-0007 -->
  Dockflow's platform `mod`, `alt`/`option`, `shift`) plus one key;
  chords are space-joined strokes. Key names normalise VS Code ->
  Dockflow (`esc`->`escape`, `up`->`arrowup`, `oem_2`->`/`, …) and back
  on export (`mod` exports as `cmd` on macOS, `ctrl` elsewhere).
- `command`: a registered command id or alias id. A leading `-` is the <!-- req:vscode-keybindings-json-0008 -->
  VS Code removal form: it unbinds that command when the key matches
  its effective/default binding.
- `when`: optional when-clause (contract `vscode-when-clauses.md`), <!-- req:vscode-keybindings-json-0009 -->
  validated with the same parser; malformed clauses are errors.
- `args`: Dockflow commands take no arguments; an entry carrying <!-- req:vscode-keybindings-json-0010 -->
  `args` applies without them and reports a warning (never silently).

## Schema + validation <!-- req:vscode-keybindings-json-0011 -->

`packages/client/src/lib/keybindings-json/` (one function per file) owns: <!-- req:vscode-keybindings-json-0012 -->

- `keybindingsJsonSchema` — the JSON Schema (draft 2020-12) for the <!-- req:vscode-keybindings-json-0013 -->
  document, shown/copyable in the editor for external tooling.
- `parseKeybindingsJson(text, known)` — JSONC-tolerant parse + <!-- req:vscode-keybindings-json-0014 -->
  schema validation. Returns entries plus per-entry errors
  (`[index].field: message`) and warnings (unknown command — kept, it
  applies if the command registers later; `args` ignored; duplicate
  command entries, last wins as in VS Code).
- `applyKeybindingsEntries(entries, base)` — folds entries in order <!-- req:vscode-keybindings-json-0015 -->
  over the profile-stack base into the user-layer
  `keybindings.overrides` + `keybindings.whenClauses` records.
  Applying replaces the user layer (the document is the user layer,
  exactly like VS Code); stack bindings not mentioned stay.
- `serializeKeybindingsJson(overrides, whenClauses, defaults, stack)` — <!-- req:vscode-keybindings-json-0016 -->
  exports the user layer: one entry per override, removal form for an
  unbind of a bound default/stack binding, effective `when` included
  so the document round-trips.

## Editor UI <!-- req:vscode-keybindings-json-0017 -->

Settings -> Keybindings gains a JSON view toggle: a monospace editor <!-- req:vscode-keybindings-json-0018 -->
seeded with the exported user layer, live validation (errors block
Apply, warnings listed), Format, Apply (replaces user layer, persists
through the same settings records, so localStorage + Postgres +
per-profile snapshots all carry it), Download `keybindings.json`,
Import from file, and Copy JSON Schema. The list editor stays the
default view.

## Verification <!-- req:vscode-keybindings-json-0019 -->

Unit tests: JSONC comments/trailing commas, key normalisation both <!-- req:vscode-keybindings-json-0020 -->
ways incl. chords, removal form, when validation, unknown/args/
duplicate warnings, apply-over-stack, export->parse->apply round-trip.
Parity §16 keybindings.json box flips when the editor ships.

## Status <!-- req:vscode-keybindings-json-0021 -->

- 2026-12-27: shipped — engine + Settings JSON view, unit tests 11/11, <!-- req:vscode-keybindings-json-0022 -->
  parity §16 keybindings.json box flipped (147 -> 148 checked / 503 open).
