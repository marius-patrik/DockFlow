# VS Code theme format as Dockflow's theme format, extended <!-- req:vscode-theme-format-0001 -->

Preserved contract detail (former plan: vscode-theme-format.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-theme-format-0002 -->

Status: plan, companion to `vscode-format-extended.md` (no dedicated PLAN row); choices D1-D7 settle with that programme. Gate: approval in DECISIONS before implementation. <!-- req:vscode-theme-format-0003 -->

## Idea in one line <!-- req:vscode-theme-format-0004 -->

A Dockflow theme **is** a VS Code colour-theme JSON document <!-- req:vscode-theme-format-0005 -->
(`name`, `type`, `colors`, `tokenColors`, `semanticHighlighting`,
`semanticTokenColors`) plus namespaced Dockflow extensions. Any VS Code
theme from the marketplace drops in and works; any Dockflow theme exports
to a valid VS Code theme (extensions stripped or kept, D4) that VS Code
itself can load. One format, no translation layer as the source of truth.

## Current import path (the gap this closes) <!-- req:vscode-theme-format-0006 -->

VS Code theme import maps a subset of `colors` keys into `--vars` <!-- req:vscode-theme-format-0007 -->
through `VSCODE_COLOR_MAP` in `packages/client/src/lib/theme-stack.ts`
and drops `tokenColors` / `semanticTokenColors`; imported themes
become colour-only profiles, Monaco syntax colours do not follow
them, and there is no export. Zed and terminal theme imports
normalise into `--vars` profiles alongside
(`packages/client/src/lib/theme-import/`). This plan inverts the
relationship: VS Code format becomes the canonical colour-theme
document, and `--vars` become a **projection** of it.

## Target format <!-- req:vscode-theme-format-0008 -->

<!-- req:vscode-theme-format-0009 -->

```jsonc
{
  // ---- stock VS Code colour theme (unchanged semantics) ----
  "name": "Dockflow Dark",
  "type": "dark",                    // dark | light | hc-dark | hc-light
  "colors": {                        // workbench colours, VS Code keys
    "editor.background": "#1f1f1f",
    "sideBar.background": "#181818",
    "statusBar.background": "#181818",
    "focusBorder": "#0078d4"
    // …any of the ~800 documented keys; unknown keys preserved
  },
  "tokenColors": [                   // TextMate scopes → Monaco rules
    { "scope": ["comment"], "settings": { "foreground": "#6a9955", "fontStyle": "italic" } }
  ],
  "semanticHighlighting": true,
  "semanticTokenColors": { "variable.readonly": "#4fc1ff" },

  // ---- Dockflow extensions, namespaced, all optional ----
  "dockflow": {
    "version": 1,
    "vars": {                        // CSS vars with no VS Code key:
      "--shell-radius": "10px",      // geometry, density, materials,
      "--density-row-height": "28px",// motion, shadows, fonts…
      "--material": "acrylic"
    },
    "light": { "colors": { /* paired light variant, D2 */ }, "vars": {} },
    "accent": "#0078d4",
    "terminal": { /* ANSI palette if not in colors as terminal.ansi* */ }
  }
}
```

Rules: <!-- req:vscode-theme-format-0010 -->

1. **Stock part is authoritative for colour.** Every Dockflow surface <!-- req:vscode-theme-format-0011 -->
   colour resolves from a `colors` key where VS Code has one. The
   `--var` projection is generated from `colors` + `dockflow.vars`,
   never hand-edited as a second source.
2. **Extensions only for what VS Code cannot express**: geometry, <!-- req:vscode-theme-format-0012 -->
   density, radius, shadows, materials, motion, fonts, shell-specific
   surfaces (omnibar, pinned rail, floating windows, panel toolbars).
   Extension keys stay CSS-var-shaped inside `dockflow.vars` so the
   existing registry/editor machinery keeps working (D3 alternative:
   dotted keys mirroring VS Code style).
3. **Unknown keys round-trip.** Import → edit → export preserves <!-- req:vscode-theme-format-0013 -->
   unrecognised `colors` keys, `tokenColors` rules and top-level fields
   verbatim (lossless). This is the property today's importer lacks.
4. **No profile special cases** (binding rule): VS Code profile becomes <!-- req:vscode-theme-format-0014 -->
   simply the profile whose colour layer is Dark Modern in this format;
   macOS/Windows/XP/Claude/ChatGPT/Zed colour layers migrate to the same
   document shape with their values expressed as `colors` +
   `dockflow.vars`. Layout/icon/keybinding layers unchanged.

## Projection: colors → CSS vars <!-- req:vscode-theme-format-0015 -->

- Grow `VSCODE_COLOR_MAP` from 36 to full coverage of keys Dockflow <!-- req:vscode-theme-format-0016 -->
  surfaces consume (editor, sidebar, activity/status/title bars, tabs,
  lists/trees, menus, inputs, buttons, badges, notifications, terminal,
  git decorations, diff, diagnostics, breadcrumbs, minimap, scrollbar…).
  VS Code parity slices next7–16 already added dedicated vars for many
  of these (list.highlight, menu.selection, gitDecoration.*, …) — the
  map is mostly bookkeeping now.
- Keys with no Dockflow surface are kept in the document, unused, and <!-- req:vscode-theme-format-0017 -->
  re-exported. Keys Dockflow needs but the theme omits fall back through
  the existing var alias chains (`theme-var-aliases.ts`) seeded from
  `editor.background/foreground` + `type`, exactly as VS Code derives
  defaults from its base theme.
- `tokenColors` → Monaco `defineTheme` rules (scope → token, fontStyle <!-- req:vscode-theme-format-0018 -->
  → italic/bold/underline; normalise short hex, known Monaco gotcha).
  `semanticTokenColors` → Monaco semantic rules where LSP provides
  tokens. This finally makes imported themes colour code correctly.
- Contrast/accessibility: reuse existing contrast gate on projected <!-- req:vscode-theme-format-0019 -->
  pairs; hc-dark/hc-light map to forced-colors-friendly defaults.

## Import / export <!-- req:vscode-theme-format-0020 -->

- **Import**: file picker + drag-drop + paste + URL (marketplace `.vsix` <!-- req:vscode-theme-format-0021 -->
  is a zip: read `package.json` `contributes.themes[]`, extract theme
  JSON; also `include` chains some themes use to inherit a base —
  resolve and flatten, keeping provenance). Becomes a user theme
  (colour layer) stackable under any profile, same as today.
- **Export**: current effective theme → `.json` valid in VS Code; <!-- req:vscode-theme-format-0022 -->
  optionally packaged as a minimal `.vsix` theme extension
  (`package.json` + theme file) so Dockflow themes publish to the
  marketplace. D4 decides whether `dockflow` block is stripped
  (clean VS Code file) or kept (round-trips back into Dockflow
  losslessly; VS Code ignores unknown top-level keys, so keeping it is
  safe — recommendation: keep, with a "strip extensions" toggle).
- Theme editor edits the document: colour rows show VS Code key + <!-- req:vscode-theme-format-0023 -->
  projected vars; `dockflow.vars` rows as today. Editing a projected
  var writes back to its source `colors` key when one exists.

## Migration of built-in profiles <!-- req:vscode-theme-format-0024 -->

1. Script converts each `profiles/*/color.json`: vars with a VS Code <!-- req:vscode-theme-format-0025 -->
   key → `colors`; the rest → `dockflow.vars`; accent/theme kind →
   `dockflow.accent` / `type`. Output `profiles/*/theme.json`
   (colour layer kind renamed or kept as `color` pointing at the new
   shape — D5).
2. Golden test: projected `--vars` before vs after migration are <!-- req:vscode-theme-format-0026 -->
   identical for every built-in profile (screenshot diff on welcome +
   shell per profile as second gate).
3. User-saved themes/settings (`appearance.themeVars` in Postgres + <!-- req:vscode-theme-format-0027 -->
   localStorage) migrate on load: same converter, versioned, old shape
   still parsed (junk-tolerant boundary rule).
4. `vscodeThemeProfile()` importer replaced by the lossless path; <!-- req:vscode-theme-format-0028 -->
   Zed/iTerm/Windows importers keep working, emitting this format.

## Slices (each atomic, PR into dev) <!-- req:vscode-theme-format-0029 -->

1. Format types + parser/normaliser + lossless round-trip tests <!-- req:vscode-theme-format-0030 -->
   (fixtures: Dark Modern, Light Modern, a marketplace theme with
   include chain, hc theme).
2. Full `colors` → vars projection map + fallback derivation; parity <!-- req:vscode-theme-format-0031 -->
   counts for mapped keys.
3. Monaco tokenColors/semantic wiring. <!-- req:vscode-theme-format-0032 -->
4. Built-in profile migration script + golden projection test. <!-- req:vscode-theme-format-0033 -->
5. Import UI (file/drop/paste/URL/.vsix) + export JSON/.vsix. <!-- req:vscode-theme-format-0034 -->
6. Theme editor on the document model; user-theme migration on load. <!-- req:vscode-theme-format-0035 -->
7. Docs/ADR (supersedes colour-layer part of ADR-0024), what's-new, <!-- req:vscode-theme-format-0036 -->
   PLAN rows.

No new dependency expected (zip reading already in tree via jszip; <!-- req:vscode-theme-format-0037 -->
JSONC comments in theme files need a tolerant parse — strip-comments
or existing parser, decide in slice 1).

## Choices for the maintainer <!-- req:vscode-theme-format-0038 -->

- **D1 Scope**: colour layer only (layout/icons/keybindings stay <!-- req:vscode-theme-format-0039 -->
  Dockflow layers — recommended) vs whole profile as one VS Code-ish
  document.
- **D2 Light/dark pairing**: VS Code themes are single-type; Dockflow <!-- req:vscode-theme-format-0040 -->
  profiles carry dark+light. Options: (a) `dockflow.light` paired
  variant inside one file (recommended, keeps one-file themes),
  (b) two theme files paired by profile, (c) single-type only,
  appearance toggle picks another theme.
- **D3 Extension shape**: `dockflow.vars` CSS-var keys (recommended, <!-- req:vscode-theme-format-0041 -->
  registry/editor reuse) vs dotted VS Code-style keys
  (`dockflow.shell.radius`) with a translation table.
- **D4 Export**: keep `dockflow` block by default (lossless return <!-- req:vscode-theme-format-0042 -->
  trip) vs strip for a pristine VS Code file. Toggle either way.
- **D5 Layer naming**: rename colour layer to `theme` (`theme.json`) <!-- req:vscode-theme-format-0043 -->
  vs keep `color.json` filename with new contents.
- **D6 Marketplace**: import from `.vsix`/URL in v1 vs file-only first. <!-- req:vscode-theme-format-0044 -->
- **D7 Canonical direction**: confirm `--vars` become projection only <!-- req:vscode-theme-format-0045 -->
  (theme editor writes `colors` keys), vs dual-editable with sync.
  Recommendation: projection only — one source of truth is the point.
