# Icon size tokens <!-- req:icon-size-tokens-0001 -->

Preserved contract detail (former plan: icon-size-tokens.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:icon-size-tokens-0002 -->

## Contract <!-- req:icon-size-tokens-0003 -->

Dockflow UI icons use exactly three shared size tokens: <!-- req:icon-size-tokens-0004 -->

<!-- req:icon-size-tokens-0005 -->

| Token | Default | Use |
| --- | ---: | --- |
| `--icon-size-sm` | `calc(var(--icon-size) * 0.875)` | dense rows, tab/search affordances | <!-- req:icon-size-tokens-0023 -->
| `--icon-size` | `1rem` | default UI, file, panel and menu icons | <!-- req:icon-size-tokens-0024 -->
| `--icon-size-lg` | `calc(var(--icon-size) * 1.25)` | activity bar, dock, empty states, prominent actions | <!-- req:icon-size-tokens-0025 -->

`appearance.iconSize` sets the base token. Small and large derive from it <!-- req:icon-size-tokens-0006 -->
unless a profile layer or theme-editor override pins either token directly.
All three tokens are registered in the theme editor, so each remains
adjustable without adding a surface-specific size variable.

Surface-specific icon-size variables are not part of the contract. Activity <!-- req:icon-size-tokens-0007 -->
bar, search, tab controls, layout controls, breadcrumbs, account chevron and
empty-state icons resolve through one of the three tokens above.

## Runtime bucketing <!-- req:icon-size-tokens-0008 -->

Legacy utility and numeric sizes remain readable at call sites, but render <!-- req:icon-size-tokens-0009 -->
through the three tokens:

- Tailwind `size-3.5` and smaller icon classes use `--icon-size-sm`. <!-- req:icon-size-tokens-0010 -->
- `size-4` uses `--icon-size`. <!-- req:icon-size-tokens-0011 -->
- `size-5` and larger icon classes use `--icon-size-lg`. <!-- req:icon-size-tokens-0012 -->
- Numeric icon props use the same buckets: at most 14 is small, 15–17 is <!-- req:icon-size-tokens-0013 -->
  base, and 18 or more is large. New literal props use the canonical values
  14, 16 or 20.

Animated, static, panel, file, brand and custom SVG icons all expose the <!-- req:icon-size-tokens-0014 -->
same bucket behaviour. Dock magnification remains a transform of the whole
dock button; the unmagnified glyph itself uses a shared token. Window-control
glyphs remain proportional to their disc because they are chrome glyphs
inside a fixed disc, not standalone UI icons.

## Enforcement <!-- req:icon-size-tokens-0015 -->

`.dev/tests/unit/icon-size-tokens.test.ts` verifies that: <!-- req:icon-size-tokens-0016 -->

- CSS and the theme registry expose exactly the three tokens; <!-- req:icon-size-tokens-0017 -->
- no surface-specific icon-size variable returns in source or profiles; <!-- req:icon-size-tokens-0018 -->
- icon tokens are never scaled with `calc()` at a call site; <!-- req:icon-size-tokens-0019 -->
- new literal numeric icon sizes are canonical; <!-- req:icon-size-tokens-0020 -->
- the CSS bucket rules cover small, base and large classes. <!-- req:icon-size-tokens-0021 -->

Vendor component libraries (`hairline`, `react-bits`) are outside the source <!-- req:icon-size-tokens-0022 -->
scan, consistent with the repository vendor exemption; Dockflow-owned icon
wrappers and surfaces are inside it.
