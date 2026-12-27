# Image slice 27 — Interactive surfaces & session verification (§42)

Contract for parity §42. No new dependencies, no profile special cases.
Compound boxes stay unchecked until every clause verifies. All pixel
processing is server-side; the client renders previews/reports and sends
parameters. Pure rules live in `src/lib/image-interactive.ts` so the
panel, server probes and unit tests share one implementation. This
slice closes the interactive-surface partials §41 recorded as data:
variable/colour fonts, mixer-brush wet paint, content-aware sampling,
co-edit presence, screen-reader announcements, keyboard-only tasks,
autosave/export session behaviour and progressive tile rendering.

## Shape

- `src/lib/image-interactive.ts` — pure catalogue + planners:
  - Interactive catalogue as data (14 cases across type, painting,
    collaboration, accessibility, session), each with group, detail,
    honest status (`handled` / `partial`) and backing procedure.
    Diacritics-folded search.
  - Type: variable-font axis model (registered + custom axes, clamp
    to axis range, `font-variation-settings` serialisation, named
    instance interpolation between two instances, preview animation
    keyframes easing between axis values), colour-font glyph layers
    (COLR-style layer stack resolved against a palette with
    foreground fallback for palette index 0xFFFF).
  - Painting: mixer-brush reservoir (load / clean / load-after-stroke,
    wet/dry/load/mix/flow model: paint deposited mixes reservoir
    colour with canvas colour sampled all-layers, reservoir picks up
    canvas colour as it depletes), content-aware sampling brush
    (include/exclude strokes build a sampling weight mask; rotation /
    scale / mirror adaptation transform for the fill source).
  - Collaboration: presence model (remote selection outlines, layer
    lock indicators with owner + expiry, follow-mode state machine:
    off → following → detached on local edit, rejoin), comment-pin
    filter (unresolved / mine / mentions) with counts.
  - Accessibility: screen-reader announcement catalogue (tool switch,
    layer navigation, slider value, dialog open/focus order) with
    EN/CS/SK announcement text generation, keyboard-only task script
    (open → select → adjust → export step validation: every step has
    a keyboard route, no pointer-only step), focus-order plan for a
    dialog (trap, initial focus, return focus).
  - Session: autosave queue (debounced, coalescing, never blocks
    painting: edits during save queue exactly one follow-up),
    background export job progress (queued → running % → done/failed
    with toast payload), server-restart recovery plan (journal replay
    order, reconnect backoff), progressive tile render plan (centre-
    out tile order by distance from viewport centre, mip-first pass).
- `src/server/image-interactive.ts` — server engine:
  - `interactiveReport(doc)` — mixer-brush stroke simulated over real
    composite pixels (reservoir colour before/after, deposited
    preview PNG), content-aware sampling mask preview PNG from
    include/exclude strokes, presence snapshot derived from document
    collaborators placeholder (empty when solo, honest), announcement
    samples for the document's layers.
  - `mixerStroke(doc, params)` — one simulated stroke with chosen
    wet/load/mix/flow, preview PNG + reservoir readout.
  - `verifyInteractive()` — deterministic fixture probes per
    catalogue case (axis clamp + instance interpolation midpoint,
    colour-glyph palette fallback, mixer reservoir depletes and picks
    up canvas colour, sampling mask excludes excluded region,
    presence lock expiry + follow detach, announcement text in three
    locales, keyboard script has no pointer-only step, autosave
    coalesces burst to one save + one follow-up, export progress
    monotonic, tile order centre-out, …).
- Procedures (auto-MCP): `image.interactiveCatalogue`,
  `image.verifyInteractive`, `image.interactiveProbe`,
  `image.interactiveReport`, `image.mixerStroke` (5 new).
- Panel: `InteractiveSection` after Detail checks — catalogue search,
  mixer-brush controls (wet/load/mix/flow sliders) with simulated
  stroke preview, sampling-mask preview, announcement samples,
  verify-all evidence readout.

## Honest scope

- Live variable-font glyph shaping and colour-font rasterisation stay
  with the type engine; axis/instance/palette rules are verified here.
- Mixer simulation runs on a downscaled composite server-side; the
  canvas brush tool keeps its own stroke path.
- Presence is the model + state machine; realtime transport stays
  with the collaboration slice. Solo documents report no peers.
- Announcements are generated text + focus plan; live-region wiring
  in every dialog stays with the accessibility programme.

## Verification

Unit tests (`tests/unit/image-interactive.test.ts`) over the pure
engine, `scripts/image-smoke.ts` slice-27 checks (catalogue, search,
probes all-pass, report over a real document, MCP tool names), Biome
on touched files, bun-build syntax for panel + server.
