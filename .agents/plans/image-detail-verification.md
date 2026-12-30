# Image slice 26 — Additional detail verification (§41)

Contract for parity §41. No new dependencies, no profile special cases.
Compound boxes stay unchecked until every clause verifies. All pixel
processing is server-side; the client renders previews/reports and sends
parameters. Pure rules live in `packages/client/src/lib/image-detail.ts` so the panel,
server probes and unit tests share one implementation.

## Shape

- `packages/client/src/lib/image-detail.ts` barrel over `packages/client/src/lib/image-detail/`
  (catalogue / type-shapes / colour / layers-painting) — pure
  catalogue + planners:
  - Detail catalogue as data (20 cases across type & shapes, colour &
    tone, layers & compositing, painting & retouch, collaboration /
    accessibility / i18n, performance & reliability), each with group,
    detail, honest status (`handled` / `partial`) and backing
    procedure. Diacritics-folded search.
  - Type: justification spacing from word/letter/glyph
    min/desired/max (reports the chosen spacing and whether it stays
    inside the limits), hyphenation break points with zone + minimum
    prefix/suffix + capitalised-word exclusion, single-line (greedy)
    vs paragraph (optimal-fit dynamic programming) composer with
    demerits, superscript/subscript size + baseline from preferences,
    text-on-path placement (arc-length point, tangent angle, flip)
    along a polyline.
  - Shapes: live corner-radius clamping, polygon/star point geometry
    from outer/inner ratio, stroke dash normalisation, shape → SVG,
    shape/type/layer-style → CSS, paste-SVG parsing (rect, circle,
    ellipse, line, polygon, path) into a shape descriptor with an
    honest `pixels` fallback note for unsupported elements.
  - Colour: Colour Table palette sorting (hue / luminance /
    popularity), Adobe `.act` palette encode/decode (768-byte table +
    optional count/transparent trailer), duotone ink curves with
    monotone/duotone/tritone/quadtone presets serialised as `.ado`
    JSON, dot-gain curve application, 32-bit HDR histogram (log bins,
    negative/over-range handling) + exposure preview mapping, proof
    presets (working CMYK, legacy Macintosh/Windows RGB, monitor RGB,
    internet sRGB, protanopia/deuteranopia/tritanopia/achromatopsia
    simulation matrices), assign-vs-convert profile policy with
    per-mode rules and remembered exceptions.
  - Layers: layer-bounds vs canvas (fully off-canvas detection,
    reveal-all rect, trim rect from alpha bounds), ordered-dither
    gradient banding check, layer-comp apply plan with partial
    warnings (missing layers, artboard-scoped state).
  - Painting: brush HUD geometry (size/hardness drag, angle/roundness
    readout), symmetry/mandala transform set (rotations + mirror),
    clone-source overlay transform (scale/rotate/flip/offset).
  - Collaboration/a11y/i18n: comment-pin transform under a layer
    matrix, version-compare summary diff, EN/CS/SK string-coverage
    report over key sets, WCAG contrast ratio + UI-scale clipping
    check at 100–200%.
  - Performance: operation-log replay determinism (canonical hash —
    same log, same hash; any reordering changes it), tile-cache
    eviction plan under a memory ceiling (LRU, graceful error before
    OOM), scratch-space readout from document/tile/history sizes.
- `packages/server/src/image-detail.ts` — server engine over real documents:
  - `detailReport(doc)` — Colour Table palette extracted from real
    composite pixels (quantised, with popularity), HDR luminance
    histogram + exposure readout, colour-blind proof previews
    (protan/deutan/tritan PNGs), duotone preview PNG, per-layer alpha
    bounds vs canvas (off-canvas flags, reveal-all/trim rects).
  - `proofPreviewDetail(doc, preset)` — one proof preset applied to
    real pixels (colour-blind simulation, legacy gamma, sRGB).
  - `exportColourTable(doc)` — `.act` bytes (base64) from the
    extracted palette; `importColourTable(bytes)` — parsed palette.
  - `shapeExport(shape)` — SVG + CSS for a shape descriptor;
    `parseSvgPaste(svg)` — descriptor + placement kind
    (shape/smart-object/path/pixels) with unsupported-element notes.
  - `verifyDetail()` — deterministic fixture probes per catalogue
    case (composer optimal beats greedy demerits, justification
    inside limits, `.act` round-trip, duotone preset round-trip,
    colour-blind matrix moves red/green together, off-canvas layer
    reveal-all, mandala symmetry closes, pin follows transform,
    coverage report finds the missing key, replay hash stable,
    tile eviction respects ceiling, …).
- Procedures (auto-MCP): `image.detailCatalogue`,
  `image.verifyDetail`, `image.detailProbe`, `image.detailReport`,
  `image.detailProofPreview`, `image.exportColourTable`,
  `image.importColourTable`, `image.shapeExport`,
  `image.parseSvgPaste` (9 new; 337 → 346 image tools).
- Panel: `DetailSection` after Print & prepress — catalogue search,
  detail report (palette swatches, histogram, layer bounds, proof
  thumbnails), proof-preset picker, `.act` download, verify-all
  evidence readout.

## Honest scope

- Variable-font axes / colour-font glyph rendering, live canvas drag
  handles, mixer-brush wet paint, content-aware sampling brushes,
  co-edit presence transport and screen-reader announcements are
  catalogue `partial` cases: the geometry/policy/coverage rules are
  verified here; the interactive surfaces stay with their own slices.
- `.ado` is a JSON preset format (Adobe's binary `.ado` is
  undocumented); `.act` is the real Adobe Colour Table byte format.
- Colour-blind simulation uses published Machado-style matrices at
  severity 1.0; proof presets are device simulations, not ICC
  reseparation.
- i18n coverage runs over key sets passed to the pure function; the
  shipped-string audit stays with the i18n programme.

## Verification

Unit tests (`.dev/tests/unit/image-detail.test.ts`) over the pure engine,
`.dev/scripts/image-smoke.ts` slice-26 checks (catalogue, search, probes
all-pass, report over a real document, `.act` round-trip, MCP tool
names), Biome on touched files, bun-build syntax for panel + server.
