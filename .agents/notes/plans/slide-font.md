# Slide slice 6 — Font (§2.3)

Status: built (2026-12-27), merge-pending stacked on slice 5. Parity 52 checked / 544 open. Caps/reflection/3-D rotation render on canvas; PPTX export carries baseline/spacing/highlight/shadow/glow/outline (pptxgenjs has no cap/reflection), import parses cap/reflection.

## Scope

PowerPoint Home §2.3 Font, shape-level character formatting (the model is
one character format per shape; run-level formatting is a later section):

- Font family picker: recent (localStorage), theme fonts (heading/body),
  searchable catalogue with per-font preview, custom family entry.
- Font size picker: standard sizes + custom, increase/decrease
  (Ctrl+] / Ctrl+[ and buttons, PowerPoint size ladder).
- Strikethrough (existing), subscript / superscript (baseline offset).
- Text effects: shadow, outline, glow, reflection, 3-D rotation —
  rendered on canvas, shadow/glow/reflection/outline exported to PPTX
  where pptxgenjs supports it.
- Character spacing presets (very tight … very loose) + custom pt.
- Kerning toggle, ligatures, number spacing/forms, stylistic sets
  (CSS font-kerning / font-variant-* / font-feature-settings).
- Change case: sentence, lower, upper, capitalize each word, toggle.
- Clear all formatting (back to theme body defaults).
- Font colour: theme colours, standard colours, custom picker, recent
  colours, eyedropper (EyeDropper API where the browser offers it).
- Highlight colour (swatches + custom + none).
- Font dialog: every character option with live preview.
- Small caps / all caps, equalize character height, baseline offset %.
- Missing-font substitution warning: deck fonts outside the catalogue
  are reported (inspector + server probe) with the substitute used.

## Contract

Model additions on `slideShapeSchema` (all defaulted, old decks parse):
`baseline` none|super|sub, `baselineOffsetPct`, `highlight`,
`charSpacingPt`, `caps` none|small|all, `equalizeHeight`,
`textShadow`, `textOutline`, `textGlow`, `textReflection`,
`textRotation3d` (degrees), `kerning`, `ligatures`
none|standard|discretionary|historical, `numberForm`
default|lining|oldstyle, `numberSpacing` default|proportional|tabular,
`stylisticSet` 0–20.

`src/lib/slide-font.ts` (pure, shared client/server): font catalogue,
size ladder + step, spacing presets, `changeCase`, `clearFormatting`,
`characterCss(shape)` style projection, `deckFonts` /
`missingFonts(deck)` with substitution map, recent-list helpers.

Server (auto-MCP): `presentations.fontCatalogue`,
`presentations.missingFonts`, `presentations.applyCharacterFormat`
(deck + slide/shape ids + patch, returns deck),
`presentations.changeCase`, `presentations.clearFormatting`.

PPTX: export baseline (`baseline` pptxgenjs option), char spacing,
caps, highlight, shadow/glow/reflection/outline via text options where
supported; import parses `baseline=`, `spc=`, `cap=`, `<a:highlight>`.

## Verification

Unit tests `tests/unit/slide-font.test.ts`; slide-smoke slice-6 checks
incl. PPTX round-trip of baseline/spacing/caps/highlight; Biome;
bun-build panel + server. No new dependencies, no profile special cases.
