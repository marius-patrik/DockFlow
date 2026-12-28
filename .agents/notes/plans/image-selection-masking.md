# Image slice 30 — Selection & Masking Verification (§45)

Contract for parity §45 in `.agents/notes/parity/photoshop.md`. Follows the
slice 27–29 pattern: catalogue as data, pure engine, server probes,
panel section, auto-MCP procedures. No new dependencies, no profile
special cases. All processing server-side (Patrik rule); the panel
only renders server results.

## Scope

- `src/lib/image-selection/catalogue.ts` — 12-case catalogue
  (operations, refine, colour/focus range, channels, display) with
  diacritics-folded search + summary, each case naming its backing
  `image.*` procedure and honest status.
- `src/lib/image-selection/mask-maths.ts` — pure alpha-mask engine
  over `Float32Array` (0..1):
  - selection algebra: add (union), subtract, intersect, xor;
  - gaussian feather (separable, radius → sigma), invert, threshold;
  - expand/contract (morphological dilate/erode, square kernel);
  - smooth (majority filter rounds corners);
  - mask statistics: coverage, bounds, centroid, histogram buckets;
  - channel calculations / Apply Image maths: multiply, screen,
    add, subtract, difference, overlay with scale + offset + invert
    + optional mask channel;
  - layer-mask density + feather application;
  - quick-mask overlay compositing (colour, opacity, masked-areas
    vs selected-areas indication).
- `src/lib/image-selection/refine.ts` — Select and Mask engine:
  - refine edge: radius blur of the edge band, contrast steepening,
    shift edge (signed expand/contract), smart-radius weighting by
    local edge strength;
  - decontaminate colours: unmultiply foreground colour from
    semi-transparent edge pixels against an estimated background;
  - colour range: sampled colours + fuzziness falloff, localized
    cluster falloff by distance from sample points, skin-tone range;
  - focus area: local gradient energy → in-focus mask with
    threshold + falloff;
  - marching ants: 50%-level contour segments (marching squares)
    with dash phase along the contour.
- `src/server/image-selection.ts` — server engine:
  - `selectionReport(doc)` — live document selection converted to a
    mask via the existing `selectionMask`, with statistics, bounds,
    contour length and quick-mask preview statistics;
  - `selectionProbe(id)` — deterministic fixture per catalogue case;
  - `verifySelection()` — all probes, pass/fail evidence;
  - `refineSelection(doc, options)` — refine the document's actual
    selection server-side, return statistics + mask PNG preview.
- Procedures (auto-MCP): `image.selectionCatalogue`,
  `image.verifySelection`, `image.selectionProbe`,
  `image.selectionReport`, `image.refineSelection` (5 new).
- Panel: `SelectionSection` after Colour — catalogue search,
  document selection report, refine controls (radius, contrast,
  shift edge, feather) with server preview, verify-all evidence.

## Honest scope

- Refine edge is the classic radius/contrast/shift model over the
  existing alpha mask, not Adobe's learned matting; smart radius is
  edge-strength weighting, stated as partial.
- Colour range / focus area run over the server composite pixels;
  no subject-detection model is claimed here (that is §17/slice 8).
- Marching ants contour is exact marching squares at 50%; dash
  animation phase is data for the client renderer.
- Compound parity boxes stay unchecked by convention; §45 boxes are
  single-clause verification items annotated with probe evidence.
