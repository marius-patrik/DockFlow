# Plan + contract: Slide §5 Design (slice 15)

Status: built (2026-12-27), merge-pending stacked on slice 14.
Parity 158 checked / 438 open.
No new dependencies, no profile special cases.

## Scope

- Themes gallery: 12 built-in themes with live mini-slide preview
  (background, title/body colour + fonts, accent band), apply scope
  all slides vs selected slide (per-slide theme override preserved
  in the model).
- Browse for themes: `.thmx` / `.potx` / theme XML import — server
  unzips (JSZip, already a dependency) and parses the DrawingML
  theme (`a:clrScheme` 12 colours, `a:fontScheme` major/minor).
  Save current theme: theme XML download + named custom themes
  stored on the deck.
- Variants gallery: colour variants (named 12-colour palettes),
  font variants (heading/body pairs incl. script notes), effect
  variants (none/subtle/moderate/intense line+fill effect style),
  background styles gallery (light/dark/accent tints).
- Customise colours: 12 theme colour slots
  (dk1 lt1 dk2 lt2 accent1-6 hlink folHlink) editable; accent/text/
  background stay in sync with slots. Customise fonts: heading/body
  free text + script variants.
- Slide Size: presets (16:9, 16:10, 4:3, A4, Letter, banner,
  overhead, 35mm, ledger, portrait variants), custom width/height,
  orientation swap, resize mode maximize (scale to fill) vs fit
  (scale + centre) applied to shape geometry + font sizes.
- Format Background pane: solid (colour + transparency), gradient
  (stops, linear/radial, direction/angle), picture/texture fill
  (file data URL, tiling offsets/scale, alignment; named CSS
  textures), pattern fill (pattern, foreground/background).
  Apply to all, reset to theme, hide background graphics per slide
  (shapes flagged `backgroundGraphic`).
- Design Ideas pane: deterministic content-aware suggestions
  (layout, theme variant, background, title/section/closing and
  picture-layout ideas) with apply / dismiss (persisted on deck) /
  refresh (seed rotation). No AI provider is faked; the engine is
  rule-based and labelled as suggestions.

## Model

Theme gains defaulted `colors` (12 slots, empty = derived),
`variant`, `effects`, `backgroundStyle`. Slide gains
`backgroundFill` (kind solid/gradient/picture/texture/pattern +
fields, prefault solid), `hideBackgroundGraphics`,
`themeOverride` (nullable theme). Shape gains
`backgroundGraphic`. Deck gains `customThemes`,
`designIdeasDismissed`. `slide.background` stays the solid colour
mirror for thumbnails/PPTX. Old decks parse unchanged.

## Engine / server / panel

Pure engine `src/lib/slide-design.ts`: theme catalogue + derived
12 colours, colour/font/effect/background variants, size presets +
`resizeDeck`, `backgroundCss`, apply background/theme scope,
theme XML parse/generate, design ideas + apply, custom theme save.
Server procedures (auto-MCP): `presentations.designCatalogue`,
`designOp` (apply theme/variant/size/background/idea, parse theme
file base64, theme XML export). Panel: Design inspector section
(gallery previews, variants, 12 colours, fonts, size, background
pane, ideas). Canvas/thumbnail/present render `backgroundCss`;
hidden background graphics filtered. EN/CS/SK strings. PPTX:
solid background colour + theme fonts (existing); gradient/
picture/pattern backgrounds export their solid mirror colour
(round-trip fidelity §23).

## Verification

Unit tests for engine; slide-smoke checks (theme XML round-trip,
resize geometry, background CSS, ideas apply); Biome on touched
files; bun-build section + server. Full tsc/headless under
parallel load is integration debt.
