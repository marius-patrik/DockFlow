# Styling §F — icon pack format + import

Contract for the last §F box: "Icon pack format documented + importable
(VS Code product icon theme / Codicons, Seti file icons)".

## What exists

- Icon customisation is settings data, theme-managed per profile:
  `appearance.customIcons` (`[{id, name, svg}]`, sanitised on parse),
  `appearance.panelIconMappings` (panel id → icon name / `brand:<slug>` /
  `custom:<id>`, optional `{icon, color}`),
  `appearance.fileIconMappings` (extension or filename → same value
  shapes; `folder` / `folder-open` keys style every folder).
- `FolderTypeIcon` renders the generic folder mapping; per-folder-name
  icons have no key space yet.
- Profile folders ship `ui-icons.json` / `file-icons.json` layers that
  set those keys, but there is no standalone pack file a user can
  import/export, and no reader for VS Code icon-theme JSON.

## Pack format (Dockflow native, version 1)

One JSON file, self-contained (SVGs inline):

```json
{
  "format": "dockflow-icon-pack",
  "version": 1,
  "label": "My pack",
  "icons": [{ "id": "rust-file", "name": "Rust file", "svg": "<svg …>" }],
  "panelMappings": { "files": "custom:rust-file" },
  "fileMappings": {
    "rs": "custom:rust-file",
    "cargo.toml": { "icon": "custom:rust-file", "color": "#dea584" },
    "folder": "custom:folder",
    "folder-open": "custom:folder-open",
    "folder:src": "custom:folder-src",
    "folder-open:src": "custom:folder-src-open"
  }
}
```

- `icons[].id` is slugified (`[a-z0-9-]`), de-duplicated; every SVG is
  sanitised with the existing `sanitizeSvg` and must contain `<svg`.
- Mapping values accept the existing shapes (string or `{icon, color}`);
  keys are lower-cased. `folder:<name>` / `folder-open:<name>` map one
  folder name; `folder` / `folder-open` map all folders.
- Import merges into the current profile's settings: imported icons
  replace same-id custom icons, imported mappings replace same-key
  mappings, everything else is untouched. Export writes the current
  custom icons + both mapping tables as a pack, so export → import
  round-trips.

## VS Code icon themes (import)

The same importer reads VS Code theme JSON, selected together with the
SVG files it references (multi-file picker; a lone JSON whose
definitions carry inline paths still imports what it can):

- **File icon theme** (Seti shape): `iconDefinitions`
  (`{id: {iconPath}}`), `fileExtensions`, `fileNames`, `folderNames`,
  `folderNamesExpanded`, `file`, `folder`, `folderExpanded`,
  `rootFolder`, `rootFolderExpanded`, plus `light` / `highContrast`
  variants are ignored (one mapping table; the base table wins).
  `iconPath` resolves against the selected files by relative path, then
  basename. Extensions map to extension keys, names to filename keys,
  folder names to `folder:<name>` keys, `file`/`folder`/`folderExpanded`
  to the generic keys. `languageIds` has no Dockflow key space and is
  reported as skipped.
- **Product icon theme** (Codicons shape): `iconDefinitions` whose ids
  are product-icon ids. Definitions with an `iconPath` resolve like
  above; definitions with only a `fontCharacter` need the theme's font
  file, which Dockflow does not embed, so they are reported as skipped
  with the reason. Imported product icons whose id names a known
  surface (data table: `files` → files panel, `source-control` → git,
  `extensions` → flow, `debug-alt` → editor, `terminal` → terminal,
  `comment-discussion` → chat, `globe` → browser, `database` → data,
  `key` → keychain, `settings-gear`/`gear` → settings, …) also set that
  panel mapping; every imported icon stays available as `custom:<id>`
  for manual mapping.
- Definitions whose SVG file was not selected are skipped and counted
  in the import report; the toast states imported icons, mappings and
  skips plainly. Nothing is faked.

## Engine

Pure module `packages/client/src/lib/icon-pack/` (one function per file, no DOM):

- `parse-icon-pack.ts` — detect + parse native pack or VS Code theme
  from `{fileName, text}` inputs into
  `{label, source, icons, panelMappings, fileMappings, skipped[]}`.
- `merge-icon-pack.ts` — merge a parsed pack over current
  customIcons/mappings (replace-by-id/key, junk-tolerant).
- `build-icon-pack.ts` — current settings → native pack document.
- `product-icon-panels.ts` — product-id → panel-id data table.

`FolderTypeIcon` gains an optional `name`; resolution order is
`folder-open:<name>` → `folder:<name>` (when open) → `folder-open` →
`folder`. `FileTree` passes the folder name. No profile branches: any
profile's layers can ship `folder:<name>` mappings as data.

## UI

Settings → Profiles → Icons gains **Import icon pack** (multi-file:
`.json` + `.svg`) and **Export icon pack** (downloads the native JSON).
Both sit beside Upload SVG icon; the section copy documents the three
accepted inputs. Import applies through `updateSettingsValues`, so it
is per-profile, persisted local + Postgres, and undoable by re-import
or mapping edits like every other icon setting.

## Verification

Unit tests: native parse (slugify/dedupe/sanitise/junk), VS Code file
theme (extensions/names/folders/generic, path + basename resolution,
missing-file skips, light-variant ignored), product theme (panel
aliases, fontCharacter skips), merge replace semantics, export →
import round-trip, folder mapping resolution order.
