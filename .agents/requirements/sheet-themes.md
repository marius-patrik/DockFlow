# Sheet requirements — Page Layout > Themes <!-- req:sheet-themes-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:sheet-themes-0002 -->
parity state and open clauses live in [sheet.md](sheet.md)
(Page Layout > Themes). No profile special cases; processing runs server-side
through the sheet procedures (auto-MCP), the panel renders.

## Scope <!-- req:sheet-themes-0003 -->

- Theme gallery: built-in themes (Office, Office 2007–2010, Facet, <!-- req:sheet-themes-0004 -->
  Integral, Ion, Organic, Retrospect, Slice, Wisp, Banded, Basis,
  Berlin, Circuit, Damask, Dividend, Droplet, Frame, Gallery,
  Metropolitan, Parallax, Quotable, Savon, Vapor Trail, View) with
  colour-swatch previews; applying one recolours the workbook (below).
- Theme colours picker: the 12 slots (Text/Background dark/light pairs, <!-- req:sheet-themes-0005 -->
  Accent 1–6, Hyperlink, Followed Hyperlink) editable via the shared
  react-colorful picker; editing any slot makes the theme custom.
  Tint/shade steps per slot are resolvable server-side
  (`resolveThemeColor`, Excel tint formula) for pickers/MCP.
- Theme fonts picker: major (headings) + minor (body) font pair, <!-- req:sheet-themes-0006 -->
  chosen from the sheet font catalogue or typed; editing makes custom.
- Theme effects picker: Office / Subtle / Moderate / Intense effect <!-- req:sheet-themes-0007 -->
  style sets (line/fill/effect styles written to the theme part).
- Save current theme: named custom themes stored on the workbook <!-- req:sheet-themes-0008 -->
  (`customThemes`, apply/delete from the gallery) and export as a
  `.thmx` file (Office theme package: `[Content_Types].xml` +
  `theme/theme1.xml`); browse for themes = import a `.thmx` (or a
  theme XML part) server-side and apply it.
- Applied consistently: applying a theme remaps every colour that <!-- req:sheet-themes-0009 -->
  equals an old-theme slot colour — or a tint/shade step of one — to
  the corresponding new-theme colour across cell styles (inline +
  workbook style table, font/fill/border), conditional-format styles,
  custom cell-style patches, custom table styles, and sheet tab
  colours; fonts equal to the old major/minor theme font remap to the
  new major/minor. Colours/fonts that match no slot are untouched
  (Excel behaviour for non-theme colours). Charts/shapes/pivots have
  no drawing model yet (noted since slice 15); they inherit the theme
  part on xlsx export, so Excel renders them themed.

## Contract <!-- req:sheet-themes-0010 -->

Model (`packages/client/src/lib/sheet-model.ts`), workbook-level, defaulted so old <!-- req:sheet-themes-0011 -->
saves stay valid:

<!-- req:sheet-themes-0012 -->

```ts
interface SheetTheme {
  name: string;
  colors: { lt1; dk1; lt2; dk2; accent1..accent6; hlink; folHlink }; // #rrggbb
  majorFont: string;
  minorFont: string;
  effects: 'office' | 'subtle' | 'moderate' | 'intense';
}
workbook.theme: SheetTheme        // default Office
workbook.customThemes: SheetTheme[] // saved customs, max 64
```

Engine (`packages/client/src/lib/sheet-themes.ts`, pure over SheetWorkbook): <!-- req:sheet-themes-0013 -->
`THEME_GALLERY`, `themeInfo`, `applyTheme(workbook, {themeId |
theme})`, `setThemeColors`, `setThemeFonts`, `setThemeEffects`
(each returns `{workbook, recoloured}` counts), `saveCustomTheme`,
`deleteCustomTheme`, `resolveThemeColor(theme, slot, tint)`,
`themeColorSteps(theme)` (slot + Excel tint steps for pickers).
Colour remap: build old→new map from slot colours and their
tint steps (-0.8..0.8 Excel steps); exact hex match
(case-insensitive, `#rgb`/`#rrggbb`/`#aarrggbb` normalised).

Theme XML (`packages/client/src/lib/sheet-theme-xml.ts`, pure string build/parse — <!-- req:sheet-themes-0014 -->
shared by xlsx and .thmx, no server imports): `themeToXml(theme)`
(ECMA `a:theme` with clrScheme/fontScheme/fmtScheme; dk1/lt1 as
sysClr windowText/window when pure black/white like Excel, srgbClr
otherwise; effectStyleLst varies by `effects`), `themeFromXml(xml)`
(junk-tolerant: missing slots fall back to Office, unknown effects
name → office).

Procedures (`packages/server/src/sheet-themes-procedures.ts`, spread into the <!-- req:sheet-themes-0015 -->
sheet router, auto-MCP): `theme` (query: current + gallery + customs
+ colour steps), `applyTheme`, `setThemeColors`, `setThemeFonts`, <!-- req:sheet-themes-0016 -->
`setThemeEffects`, `saveCustomTheme`, `deleteCustomTheme`, <!-- req:sheet-themes-0017 -->
`exportTheme` (`.thmx` base64 + file name, built server-side with
JSZip), `importTheme` (base64 `.thmx`/theme XML → applied workbook).
Base64 capped pre-decode like other uploads.

xlsx round-trip: export replaces/adds `xl/theme/theme1.xml` in the <!-- req:sheet-themes-0018 -->
zip post-process (ExcelJS writes its default theme; ours overwrites
it, content-type/rel already present from ExcelJS); import reads
`xl/theme/theme1.xml` via the existing JSZip extras pass and sets
`workbook.theme`. Custom themes are Dockflow-side (Excel stores them
as files, which `.thmx` export covers).

Panel: `SheetThemesSection` sidebar section (gallery swatches, <!-- req:sheet-themes-0019 -->
12 colour slots with the shared `ColorPicker`, major/minor selects,
effects select, save-custom name + list, export/import `.thmx`),
EN/CS/SK i18n. Workbook extras preserve `theme`/`customThemes`
across Univer snapshots (same mechanism as slice-12 styles).

## Verification <!-- req:sheet-themes-0020 -->

Unit tests `.dev/tests/unit/sheet-themes.test.ts` (gallery shape, tint <!-- req:sheet-themes-0021 -->
math, remap across surfaces, custom save/delete, XML round-trip,
junk-tolerant parse), smoke additions in `.dev/scripts/sheet-smoke.ts`
(apply → xlsx export → import theme survives; `.thmx` export →
import applies), scoped biome + build. Full `tsc` OOM caveat noted
in the slice report.
