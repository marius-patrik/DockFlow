# Styling §A — colour format freedom + alpha in the value

Contract for the slice flipping the two §A boxes in
`.agents/notes/STYLING-ENGINE.md`: "Colour format freedom" and "Alpha is part of
the colour value".

## Problem

CSS itself accepts any colour format in a custom property, and the
browser resolves it. The gaps are Dockflow's own consumers:

- `parseCssColor` (`src/lib/color/parse-css-color.ts`) — used by canvas
  consumers (Monaco palette, xterm, ColorPicker hex conversion,
  `withAlpha`, `mixColors`) — only parses hex, rgb(a) with 0–255
  channels, oklch/oklab/lab/lch with degree hues, `color(srgb|display-p3)`
  and `transparent`. A theme var authored as `hsl(...)`, a named colour
  (`rebeccapurple`), `color-mix(...)`, percentage rgb channels, or a
  `turn`/`rad` hue silently falls back to black in those consumers.
- Settings colour validation (`src/lib/settings-validation.ts`) only
  accepts hex / rgba() / oklch() / transparent, so a valid CSS colour
  like `lab(60% 20 -30)` or `color-mix(in oklch, red, blue)` is
  rejected in Settings even though the theme layer would honour it.

## Contract

- `parseCssColor(value): Rgba | null` additionally parses:
  - `hsl()` / `hsla()`, comma and space syntax, hue in
    deg/grad/rad/turn or unitless, negative hues wrap.
  - `rgb()` / `rgba()` percentage channels and `none` channels (→ 0).
  - Hue units and `none` in oklch/lch; percentage chroma in oklch.
  - All 148 CSS named colours (table in
    `src/lib/color/named-css-colors.ts`, constants file).
  - `color-mix(in <space>, <colour> [<pct>%], <colour> [<pct>%])`
    recursively (nested mixes, named/hex/functional operands), spaces
    `srgb`, `srgb-linear`, `hsl`, `oklab`, `oklch`, `lab`, `lch`;
    polar spaces interpolate hue on the shorter arc; percentages
    normalise per spec and a sum under 100% scales alpha.
  - Alpha is always read from the value itself (hex alpha digits,
    `/ alpha`, hsla/rgba alpha, mix alpha) and preserved in `Rgba.a`.
- Relative colour syntax (`oklch(from …)`) and `var()` chains stay
  browser-resolved: computed-style reads already return resolved
  lab()/color() forms, which parse. `parseCssColor` returns null for
  them rather than guessing.
- `isCssColor(value): boolean` (`src/lib/color/is-css-color.ts`) is the
  single validator: true when `parseCssColor` succeeds, or the value is
  a syntactically colour-shaped expression the browser resolves
  (`var(--…)`, `color-mix(…)` containing `var(`, relative colour,
  `currentcolor`, system colour keywords). Settings colour fields use
  it; the error message names the accepted families.
- No profile special cases, no new dependencies, defaults unchanged:
  existing authored values parse identically.

## Verification

Unit tests (`tests/unit/colour-formats.test.ts`): hsl variants, named
colours, percentage/none rgb, hue units, color-mix in srgb/oklch/hsl
incl. percentage normalisation + alpha scaling + nesting, alpha
preservation across formats, validator accept/reject matrix, settings
validation accepting lab/color-mix/named and rejecting junk.
