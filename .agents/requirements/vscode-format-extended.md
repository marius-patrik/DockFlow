# VS Code format, extended — icons, settings, profiles <!-- req:vscode-format-extended-0001 -->

Preserved contract detail (former plan: vscode-format-extended.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-format-extended-0002 -->

Decision: themes should be "just that format <!-- req:vscode-format-extended-0003 -->
extended"; "same for icons and file icons"; "and settings and profiles".
This plan extends the colour-theme plan to every customisation surface.
**Approved 2026-12-28; no dedicated PLAN row** (icons, settings,
keybindings, profiles import/export; VS Code parity remainder is
in PLAN BACKLOG). Companion
to `vscode-theme-format.md` (colour themes); where they overlap
(theme pointers in settings, profile packaging) this document is
the authority.

## Principle <!-- req:vscode-format-extended-0004 -->

**The VS Code document is the canonical format. Dockflow is a superset, <!-- req:vscode-format-extended-0005 -->
never a translation.**

- A Dockflow colour theme *is* a VS Code colour theme JSON <!-- req:vscode-format-extended-0006 -->
  (`name`, `type`, `colors`, `tokenColors`, `semanticTokenColors`,
  `semanticHighlighting`) plus a `dockflow` extension object.
- A Dockflow file-icon theme *is* a VS Code file icon theme JSON <!-- req:vscode-format-extended-0007 -->
  (`iconDefinitions`, `file`, `folder`, `folderExpanded`, `rootFolder`,
  `rootFolderExpanded`, `fileNames`, `fileExtensions`, `languageIds`,
  `folderNames`, `folderNamesExpanded`, `rootFolderNames`,
  `rootFolderNamesExpanded`, `light`, `highContrast`,
  `hidesExplorerArrows`, `fonts`) plus `dockflow`.
- A Dockflow product (UI) icon theme *is* a VS Code product icon theme <!-- req:vscode-format-extended-0008 -->
  JSON (`fonts`, `iconDefinitions` of `fontCharacter`/`fontId`) plus
  `dockflow` (SVG/animated definitions VS Code cannot express).
- Dockflow settings *are* a VS Code `settings.json` (JSONC, flat dotted <!-- req:vscode-format-extended-0009 -->
  keys, `[language]` override blocks) — VS Code keys keep their VS Code
  names and meaning; Dockflow-only keys live under `dockflow.*`.
- Dockflow keybindings *are* a VS Code `keybindings.json` (array of <!-- req:vscode-format-extended-0010 -->
  `{key, command, args?, when?}`, `-command` removes a default).
- A Dockflow profile *is* a VS Code `.code-profile` (name, settings, <!-- req:vscode-format-extended-0011 -->
  keybindings, snippets, tasks, extensions, globalState) plus a
  `dockflow` extension object carrying what VS Code has no slot for
  (layer stack, layout, context menu, video layer, per-panel state).
- A shareable Dockflow theme/profile package *is* a VS Code extension <!-- req:vscode-format-extended-0012 -->
  layout (`package.json` with `contributes.themes` /
  `contributes.iconThemes` / `contributes.productIconThemes`, theme
  files, icon/font assets) plus `contributes.dockflow*`; `.vsix` and
  plain zip both import.

Consequences we want: any VS Code theme, icon theme, settings file or <!-- req:vscode-format-extended-0013 -->
profile imports and works; anything Dockflow exports opens in VS Code
and does the closest correct thing there (extension object ignored);
the ecosystem's tooling (schema completion, theme generators, icon
packs, dotfiles repos) works on our files unchanged.

## Lossless, defined <!-- req:vscode-format-extended-0014 -->

"Lossless import/export" is a testable contract, not a vibe: <!-- req:vscode-format-extended-0015 -->

1. **Unknown preserved verbatim.** Any key Dockflow does not understand <!-- req:vscode-format-extended-0016 -->
   — a future VS Code colour id, an extension's settings, a
   `globalState` entry, an icon definition we cannot render — is stored
   raw in the document and re-exported byte-identical in value. Nothing
   is dropped because we have no consumer for it yet.
2. **Round-trip identity.** For every fixture: import → export → <!-- req:vscode-format-extended-0017 -->
   deep-equal to the original (modulo key order and whitespace), and
   export → import → deep-equal to the Dockflow document. Property
   tests over the fixture corpus, not examples.
3. **JSONC fidelity.** `settings.json`/`keybindings.json` are JSONC: <!-- req:vscode-format-extended-0018 -->
   comments and trailing commas parse; when Dockflow edits a file it
   edits the concrete syntax tree so comments, ordering and formatting
   outside the edited key survive. (Needs a JSONC CST parser —
   `jsonc-parser` is the obvious candidate, it is what VS Code uses;
   dependency decision D5.)
4. **Assets travel.** Relative `iconPath`/`fonts[].src` resolve against <!-- req:vscode-format-extended-0019 -->
   the package; export bundles referenced SVG/PNG/WOFF assets at the
   same relative paths. A lone JSON with missing assets still imports,
   reports exactly what is missing, and keeps the definitions so
   re-export is still lossless.
5. **No silent downgrade.** Where Dockflow can express more than VS <!-- req:vscode-format-extended-0020 -->
   Code (animated icons, layout layers), export keeps the full data in
   the `dockflow` object and derives the best VS Code-native subset;
   the export report names anything VS Code will ignore.

## Where we are today (the gaps this closes) <!-- req:vscode-format-extended-0021 -->

- Colour: `vscodeThemeProfile` imports VS Code colour JSON into our <!-- req:vscode-format-extended-0022 -->
  `--var` layer — one-way, lossy (unknown colours dropped, tokenColors
  approximated), no export back to VS Code format.
- File icons: `packages/client/src/lib/icon-pack/` imports VS Code file/product icon <!-- req:vscode-format-extended-0023 -->
  themes into `appearance.customIcons` + mapping tables — lossy by
  design: `light`/`highContrast` variants ignored, `languageIds`
  skipped, font-glyph definitions skipped, `rootFolder*` and
  `hidesExplorerArrows` unhandled, export is our native pack JSON.
- UI icons: settings keys (`appearance.uiIconPack`, custom SVG icons, <!-- req:vscode-format-extended-0024 -->
  panel mappings); no product-icon-theme document at all. The VS Code
  profile hand-ships Codicon-like SVGs in `ui-icons.json`.
- Settings: 369 schema keys in our own `settings.json` registry <!-- req:vscode-format-extended-0025 -->
  (`general.*`, `appearance.*`, …), values in a flat record synced to
  Postgres, per-profile buckets (`settingsByProfile`). Some VS Code
  keys already exist as settings (`workbench.productIconTheme`), most
  equivalents have Dockflow names (`appearance.*` vs `workbench.*`).
- Keybindings: `keybindings.overrides` map (command → chord, `""` <!-- req:vscode-format-extended-0026 -->
  unbinds) inside settings; command ids already VS Code-shaped
  (`workbench.action.showCommands`).
- Profiles: folder of 7 layer JSONs (`profile.json` manifest + layout / <!-- req:vscode-format-extended-0027 -->
  color / ui-icons / file-icons / context-menu / keybindings / video),
  zip import/export, settings bucket per profile. No `.code-profile`
  reader or writer.

## 1. File icon themes <!-- req:vscode-format-extended-0028 -->

Canonical document = VS Code file icon theme + extension: <!-- req:vscode-format-extended-0029 -->

<!-- req:vscode-format-extended-0030 -->

```jsonc
{
  "iconDefinitions": { "_ts": { "iconPath": "./icons/ts.svg" },
                       "_glyph": { "fontCharacter": "\\E001",
                                   "fontColor": "#519aba", "fontId": "seti" } },
  "fonts": [{ "id": "seti", "src": [{ "path": "./seti.woff", "format": "woff" }],
              "weight": "normal", "style": "normal", "size": "150%" }],
  "file": "_file", "folder": "_folder", "folderExpanded": "_folder_open",
  "rootFolder": "_root", "rootFolderExpanded": "_root_open",
  "fileNames": { "package.json": "_npm", "packages/client/src/package.json": "_npm_src" },
  "fileExtensions": { "ts": "_ts", "d.ts": "_dts" },
  "languageIds": { "typescript": "_ts" },
  "folderNames": { "src": "_folder_src" },
  "folderNamesExpanded": { "src": "_folder_src_open" },
  "hidesExplorerArrows": false,
  "light": { "file": "_file_light" },
  "highContrast": { },
  "dockflow": {
    "colorMode": "brand",            // brand | monochrome | tint
    "tint": "#7c6cf0",
    "brandMappings": { "rs": "brand:rust" },   // Simple Icons slugs
    "animated": { "_ts": { "svg": "<svg …>" } } // Lucide-animated defs
  }
}
```

- Resolution order exactly VS Code's: `fileNames` (incl. parent-path <!-- req:vscode-format-extended-0031 -->
  prefixed) → longest `fileExtensions` match (`d.ts` beats `ts`) →
  `languageIds` (via our language detection) → `file`; folders:
  `folderNamesExpanded`/`folderNames` → `folderExpanded`/`folder`;
  root folder variants at workspace root. `light`/`highContrast`
  override per-key based on the active colour theme type, falling
  through to base — this replaces today's "variants ignored".
- Font glyphs render for real: bundled WOFF loaded via `@font-face` <!-- req:vscode-format-extended-0032 -->
  from the package (data URI in-app), `fontCharacter`/`fontColor`/
  `fontSize` honoured — replaces today's "skipped" report.
- `hidesExplorerArrows` honoured by the file tree (chevron hidden, <!-- req:vscode-format-extended-0033 -->
  indent spacer kept).
- Our current mapping tables become a *view* over this document: <!-- req:vscode-format-extended-0034 -->
  editing a mapping in Settings edits the document; brand/custom
  mappings that VS Code cannot express live in `dockflow` and still
  round-trip. Built-in packs (brand, generic) ship as documents in
  this format; the VS Code profile ships Seti-shaped data.
- Selection pointer is the VS Code setting: `workbench.iconTheme`. <!-- req:vscode-format-extended-0035 -->

File icon import/export is built: `parse-vscode-icon-theme.ts` <!-- req:vscode-format-extended-0036 -->
imports every table (extensions, names incl. parent-path, languageIds,
folder/root-folder names, light/highContrast variants) into mappings,
keeps the document verbatim per account
(`appearance.vscodeIconThemeDocuments`), and reports missing assets
and preserved parts (font glyphs, fonts, hidesExplorerArrows,
unknown keys); `serialize-vscode-file-icon-theme.ts` exports the
VS Code document + `icons/*.svg` assets as a zip bundle, Dockflow-only
mappings in the `dockflow` object, round-trip tested (unit + seeded
property). Resolution follows VS Code order with variant fallthrough
(`resolve-file-icon-mapping.ts`). Font-glyph rendering via `@font-face` and `hidesExplorerArrows` in the tree are built. Remaining: mapping UI editing the document directly.

## 2. Product (UI) icon themes <!-- req:vscode-format-extended-0037 -->

Canonical document = VS Code product icon theme + extension. VS Code <!-- req:vscode-format-extended-0038 -->
requires glyph fonts (single colour); Dockflow icons are SVG/animated,
so the extension carries the rich form and export derives the font:

<!-- req:vscode-format-extended-0039 -->

```jsonc
{
  "fonts": [{ "id": "dockflow", "src": [{ "path": "./dockflow.woff", "format": "woff" }],
              "weight": "normal", "style": "normal", "size": "100%" }],
  "iconDefinitions": {
    "files": { "fontCharacter": "\\E000", "fontId": "dockflow" },
    "source-control": { "fontCharacter": "\\E001", "fontId": "dockflow" }
  },
  "dockflow": {
    "pack": "animated",              // animated | static
    "colorMode": "inherit", "size": 16, "strokeWidth": 1.5,
    "svgDefinitions": { "files": "<svg …>" },        // rich form, wins in Dockflow
    "panelMappings": { "git": "source-control" },    // panel id → product icon id
    "customIcons": [{ "id": "mine", "name": "Mine", "svg": "<svg …>" }]
  }
}
```

- Icon ids are VS Code's product icon ids (`files`, `search`, <!-- req:vscode-format-extended-0040 -->
  `source-control`, `debug-alt`, `extensions`, `settings-gear`, …);
  every Dockflow surface gets a stable id in one registry (general
  mechanism, panels map to ids as data — no profile special cases).
  Unknown ids in an imported theme are preserved and usable.
- Import: glyph themes render via `@font-face`; `svgDefinitions` (ours <!-- req:vscode-format-extended-0041 -->
  or another Dockflow export) render as SVG. Codicons import as-is.
- Export to VS Code: generate the WOFF from `svgDefinitions` <!-- req:vscode-format-extended-0042 -->
  (deterministic PUA codepoints from U+E000) so the exported theme is
  valid in VS Code — built with no dependency (`svg-glyph-contours.ts`
  + `build-woff-font.ts`, decision D2): paths/shapes/transforms and <!-- req:vscode-format-extended-0043 -->
  stroke-to-outline convert to glyph contours; an SVG a <!-- req:vscode-format-extended-0044 -->
  single-colour glyph cannot express (gradient, text, `<use>`, dash,
  clip) keeps its `iconPath` definition and is named in export
  warnings.
- Selection pointer: `workbench.productIconTheme` (already a setting). <!-- req:vscode-format-extended-0045 -->

Product icon import/export is built on the same document core: <!-- req:vscode-format-extended-0046 -->
panel mappings ride in `dockflow.panelMappings`, preserved
font-glyph definitions and `fonts` re-export verbatim so Codicons
stay valid in VS Code, and SVG definitions travel inline for
lossless Dockflow re-import. Glyph rendering and SVG→WOFF generation on export are built (D2, no dependency).

## 3. Settings (`settings.json`) <!-- req:vscode-format-extended-0047 -->

Canonical document = VS Code `settings.json` (JSONC): <!-- req:vscode-format-extended-0048 -->

<!-- req:vscode-format-extended-0049 -->

```jsonc
{
  // VS Code keys keep VS Code names/meaning:
  "workbench.colorTheme": "Dockflow Dark",
  "workbench.iconTheme": "dockflow-brand",
  "workbench.productIconTheme": "dockflow-animated",
  "editor.fontSize": 14,
  "editor.tabSize": 2,
  "files.autoSave": "afterDelay",
  "terminal.integrated.fontFamily": "…",
  "[typescript]": { "editor.defaultFormatter": "…" },
  // Dockflow-only keys, namespaced:
  "dockflow.general.language": "en",
  "dockflow.appearance.sidebarWidth": 300,
  "dockflow.music.crossfadeSeconds": 4,
  // Unknown/extension keys: preserved verbatim, listed in Settings UI
  // under "Imported / unknown" so nothing is invisible.
  "someExtension.someSetting": true
}
```

- **Key mapping table is data**, one row per setting: Dockflow key → <!-- req:vscode-format-extended-0050 -->
  VS Code key where a true equivalent exists (`editor.*`,
  `workbench.*`, `files.*`, `terminal.integrated.*`, `git.*`,
  `search.*`, `debug.*`, `window.*`, `breadcrumbs.*`, …), else
  `dockflow.<current key>`. Value mapping where enums differ
  (e.g. our boolean ↔ VS Code enum) is part of the row, both ways,
  and must be bijective or the row stays `dockflow.*` — losslessness
  beats cleverness. Decision D4: rename internal keys to the file
  keys outright vs keep internal keys + mapping layer (recommendation:
  file keys become canonical, internal record stores file keys;
  one migration, no permanent translation layer to drift).
- Scopes mirror VS Code: default < user < profile < workspace <!-- req:vscode-format-extended-0051 -->
  (`.vscode/settings.json` in a repo!) < folder < language override.
  Workspace settings support falls out of this and is a feature:
  opening a repo applies its `.vscode/settings.json` editor/workbench
  subset. Remote/SSH host settings scope later, same mechanism.
- Our `settings.json` schema registry generates a JSON Schema for <!-- req:vscode-format-extended-0052 -->
  `dockflow.*` keys (types, enums, defaults, descriptions, i18n) so
  editing the file in Dockflow *or* VS Code gets completion/hover —
  the registry stays the single source, schema is derived.
- Storage: the document is the value. Per-profile bucket = <!-- req:vscode-format-extended-0053 -->
  that profile's `settings.json`; Postgres sync stores documents
  (JSONC text or parsed + raw-unknown sidecar — D5 decides; text is
  the only fully comment-lossless option).
- Settings UI edits the same document; "Open settings.json" shows the <!-- req:vscode-format-extended-0054 -->
  real file, edits apply live, invalid JSONC shows parse errors
  inline and never clobbers the last good document.

Settings import/export is built: `parse-vscode-settings.ts` maps <!-- req:vscode-format-extended-0055 -->
known keys, imports `dockflow.*` back to Dockflow keys, and keeps
unknown/extension/language/theme-pointer keys verbatim in
`preserved` (persisted per account); `serialize-vscode-settings.ts`
exports every present key under its VS Code name (renamed via the
shared `vscode-settings-key-map.ts` table, Dockflow-only under
`dockflow.*`) plus preserved keys verbatim, so import → export and
export → import round-trip losslessly (unit + seeded property
tests). The launchpad import card carries both directions.

## 4. Keybindings (`keybindings.json`) <!-- req:vscode-format-extended-0056 -->

Canonical document = VS Code array form: <!-- req:vscode-format-extended-0057 -->

<!-- req:vscode-format-extended-0058 -->

```jsonc
[
  { "key": "ctrl+shift+p", "command": "workbench.action.showCommands" },
  { "key": "cmd+k cmd+s", "command": "workbench.action.openKeybindings" },
  { "key": "ctrl+b", "command": "-workbench.action.toggleSidebarVisibility",
    "when": "editorFocus" },
  { "key": "ctrl+alt+m", "command": "dockflow.music.togglePlayback",
    "args": { "fade": true } }
]
```

- Today's `keybindings.overrides` map migrates to this array (`""` <!-- req:vscode-format-extended-0059 -->
  unbind → `-command` removal entry). `mod+` becomes platform-explicit
  on export (`ctrl+`/`cmd+`), `mod` kept as a Dockflow-accepted alias
  on import. Chords, `when` clauses (already supported), `args`
  (new: parameterised commands) all first-class.
- Command ids: VS Code ids where the command is the same command, <!-- req:vscode-format-extended-0060 -->
  `dockflow.*` otherwise — same rule as settings keys.

## 5. Profiles (`.code-profile`) <!-- req:vscode-format-extended-0061 -->

Canonical document = VS Code profile export + extension: <!-- req:vscode-format-extended-0062 -->

<!-- req:vscode-format-extended-0063 -->

```jsonc
{
  "name": "Dockflow",
  "icon": "dockflow",
  "useDefaultFlags": { "settings": false, "keybindings": false },
  "settings": "{ \"workbench.colorTheme\": \"…\", … }",   // JSONC text
  "keybindings": "[ … ]",
  "snippets": { "typescript.json": "{ … }" },
  "tasks": "{ \"version\": \"2.0.0\", \"tasks\": [] }",
  "extensions": [{ "identifier": { "id": "dbaeumer.vscode-eslint" },
                   "version": "3.0.0", "disabled": false }],
  "globalState": { "workbench.activityBar.location": "default" },
  "dockflow": {
    "id": "dockflow", "description": "…",
    "stack": ["layout", "color", "ui-icons", "file-icons",
              "context-menu", "keybindings", "video"],
    "layers": { "layout": { }, "context-menu": { }, "video": { } },
    "themes": { "color": { }, "fileIcons": { }, "productIcons": { } }
  }
}
```

- Import a real `.code-profile`: settings/keybindings apply through <!-- req:vscode-format-extended-0064 -->
  §3/§4; snippets import into the editor snippet store; tasks import
  as tasks; `globalState` UI-state keys we understand (activity bar,
  sidebar/panel visibility+position, zen) map to layout, the rest
  preserved raw; `extensions` list is reported and — decision D3 —
  optionally installed from Open VSX into a Dockflow extension host
  (out of scope until an extension host exists; until then the list
  round-trips untouched and the import report says so plainly).
- Export a Dockflow profile: settings/keybindings/snippets/tasks in <!-- req:vscode-format-extended-0065 -->
  native slots, themes referenced by `workbench.*Theme` pointers and
  bundled when exporting as package (§6), everything Dockflow-only in
  `dockflow`. Opens in VS Code as a working profile.
- Built-in profiles (dockflow/vscode/macos/windows/xp/zed/…) migrate <!-- req:vscode-format-extended-0066 -->
  from 7-layer folders to this shape: `color` layer → colour theme
  document, `ui-icons` → product icon theme, `file-icons` → file icon
  theme, `keybindings` → keybindings array, remaining layers
  (layout/context-menu/video) → `dockflow.layers`. Layer stacking and
  inheritance stay — a profile's `dockflow.stack` can still compose
  documents from other profiles; stacking is our extension, each
  document in the stack is still a valid VS Code document.
- Per-profile settings buckets (§3) and profile switching semantics <!-- req:vscode-format-extended-0067 -->
  are unchanged; only the stored shape changes.

## 6. Packaging <!-- req:vscode-format-extended-0068 -->

- Shareable package = VS Code extension layout in a zip (`.vsix` <!-- req:vscode-format-extended-0069 -->
  accepted): `package.json` (`name`, `displayName`, `version`,
  `engines.vscode`, `contributes.themes[]` `{label, uiTheme, path}`,
  `contributes.iconThemes[]` `{id, label, path}`,
  `contributes.productIconThemes[]` `{id, label, path}`,
  `contributes.dockflowProfiles[]`, `contributes.dockflowLayers[]`),
  theme/icon JSONs, `icons/*.svg`, `fonts/*.woff`.
- Import accepts: `.code-profile`, colour theme JSON, file/product <!-- req:vscode-format-extended-0070 -->
  icon theme JSON (+ assets), `settings.json`, `keybindings.json`,
  extension zip/`.vsix`, current profile zip (legacy, migrated),
  current native icon pack (legacy, migrated). Detection by content,
  as today. One import report listing applied / preserved-unknown /
  missing-asset / ignored-by-design, per document.
- Versioning: package `version` follows the commit-count version <!-- req:vscode-format-extended-0071 -->
  rule; theme documents carry no version (VS Code has none) — the
  `dockflow` object carries `"formatVersion": 1` for our extensions.

## Migration plan (strangler, each step shippable) <!-- req:vscode-format-extended-0072 -->

1. **Documents + round-trip core.** Pure parsers/serialisers per <!-- req:vscode-format-extended-0073 -->
   document kind in `packages/client/src/lib/vscode-format/` (one function per file),
   unknown-preservation, fixture corpus (Seti, Codicons, a Material
   icon theme, Dark Modern, a real exported `.code-profile`, a
   dotfiles `settings.json` with comments), round-trip property
   tests. No UI change; import paths switch to the new core behind
   the existing buttons, reports get honest.
2. **File icons full fidelity.** light/highContrast, languageIds, <!-- req:vscode-format-extended-0074 -->
   rootFolder, hidesExplorerArrows, font glyphs; mapping UI edits the
   document; export = VS Code document + assets zip.
3. **Product icons.** Id registry, glyph rendering, Codicons import, <!-- req:vscode-format-extended-0075 -->
   SVG definitions in extension, font generation on export (D2).
4. **Settings document.** Key mapping table, JSONC CST editing, <!-- req:vscode-format-extended-0076 -->
   schema generation, scopes incl. workspace `.vscode/settings.json`,
   unknown-key UI, storage migration (D4/D5).
5. **Keybindings document.** Array form, args, migration of overrides. <!-- req:vscode-format-extended-0077 -->
6. **Profiles.** `.code-profile` import/export, built-ins migrated, <!-- req:vscode-format-extended-0078 -->
   package layout import/export, legacy formats read-only migrated.
7. **Cleanup.** Native icon pack + 7-layer folder become legacy <!-- req:vscode-format-extended-0079 -->
   import-only; docs/PRD/parity updated; VS Code profile exact-match
   test re-run against documents (it should get *more* exact).

## Decisions for the maintainer <!-- req:vscode-format-extended-0080 -->

- **D1 Namespace:** extension object key `dockflow` + settings prefix <!-- req:vscode-format-extended-0081 -->
  `dockflow.*` (recommended) vs `$dockflow` / `dockflow.*` only.
- **D2 Product-icon font generation:** built without a dependency — <!-- req:vscode-format-extended-0082 -->
  in-repo SVG→contours→WOFF generation, exports valid in VS Code,
  named warnings for SVGs a glyph cannot express.
- **D3 Extensions in profiles:** preserve+report only (recommended <!-- req:vscode-format-extended-0083 -->
  until an extension host exists) vs Open VSX install now.
- **D4 Settings keys:** file keys canonical + one migration <!-- req:vscode-format-extended-0084 -->
  (recommended) vs permanent internal↔file mapping layer.
- **D5 JSONC:** add `jsonc-parser` (VS Code's own, CST editing, <!-- req:vscode-format-extended-0085 -->
  comment-lossless; recommended) vs hand-rolled strip-comments parse
  (comments lost on edit).
- **D6 Workspace settings:** apply repo `.vscode/settings.json` <!-- req:vscode-format-extended-0086 -->
  automatically on open (VS Code behaviour, recommended, with the
  usual trust prompt for executable-adjacent keys) vs opt-in per repo.

## Non-goals <!-- req:vscode-format-extended-0087 -->

- Running VS Code extensions (separate programme; D3 only preserves <!-- req:vscode-format-extended-0088 -->
  the list). TextMate grammar authoring beyond what colour themes
  reference. Settings Sync protocol compatibility. Marketplace
  publishing (package layout makes it possible later, not now).
