# Icon size tokens

## Contract

Dockflow UI icons use exactly three shared size tokens:

| Token | Default | Use |
| --- | ---: | --- |
| `--icon-size-sm` | `calc(var(--icon-size) * 0.875)` | dense rows, tab/search affordances |
| `--icon-size` | `1rem` | default UI, file, panel and menu icons |
| `--icon-size-lg` | `calc(var(--icon-size) * 1.25)` | activity bar, dock, empty states, prominent actions |

`appearance.iconSize` sets the base token. Small and large derive from it
unless a profile layer or theme-editor override pins either token directly.
All three tokens are registered in the theme editor, so each remains
adjustable without adding a surface-specific size variable.

Surface-specific icon-size variables are not part of the contract. Activity
bar, search, tab controls, layout controls, breadcrumbs, account chevron and
empty-state icons resolve through one of the three tokens above.

## Runtime bucketing

Legacy utility and numeric sizes remain readable at call sites, but render
through the three tokens:

- Tailwind `size-3.5` and smaller icon classes use `--icon-size-sm`.
- `size-4` uses `--icon-size`.
- `size-5` and larger icon classes use `--icon-size-lg`.
- Numeric icon props use the same buckets: at most 14 is small, 15–17 is
  base, and 18 or more is large. New literal props use the canonical values
  14, 16 or 20.

Animated, static, panel, file, brand and custom SVG icons all expose the
same bucket behaviour. Dock magnification remains a transform of the whole
dock button; the unmagnified glyph itself uses a shared token. Window-control
glyphs remain proportional to their disc because they are chrome glyphs
inside a fixed disc, not standalone UI icons.

## Enforcement

`.dev/tests/unit/icon-size-tokens.test.ts` verifies that:

- CSS and the theme registry expose exactly the three tokens;
- no surface-specific icon-size variable returns in source or profiles;
- icon tokens are never scaled with `calc()` at a call site;
- new literal numeric icon sizes are canonical;
- the CSS bucket rules cover small, base and large classes.

Vendor component libraries (`hairline`, `react-bits`) are outside the source
scan, consistent with the repository vendor exemption; Dockflow-owned icon
wrappers and surfaces are inside it.
