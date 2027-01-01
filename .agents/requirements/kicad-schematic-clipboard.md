# KiCad schematic clipboard + drag-keep-connections (slice 43) <!-- req:kicad-schematic-clipboard-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning checklist [kicad.md](kicad.md) §2. <!-- req:kicad-schematic-clipboard-0002 -->

## Engine (`plugins/pcb/functions/schematic-clipboard.ts`, pure) <!-- req:kicad-schematic-clipboard-0003 -->

- **Clipboard payload** — versioned JSON document <!-- req:kicad-schematic-clipboard-0004 -->
  (`format: 'dockflow.kicad.schematic-clipboard'`, `version: 1`) carrying
  the selected symbols/wires/labels/junctions/no-connects verbatim
  (fields, flags, mirror, unit, body style, pin swaps, wire stroke,
  label shape/style), the embedded symbol definitions for every copied
  `libId` (so a paste into another project resolves its symbols), the
  selection origin (bounds centre) and per-kind counts.
  `copyToClipboard(schematic, uuids)` returns payload + counts;
  `clipboardToText(payload)` is the system-clipboard text form (the
  cross-sheet/cross-project transport); `parseClipboardText(text)` is
  junk-tolerant: wrong format/version, non-finite numbers, oversized
  strings/arrays and unknown keys are refused or dropped, never thrown
  into the panel. `cutToClipboard` = copy + delete in one result.
- **Paste** — `pasteClipboard(target, payload, options)` with <!-- req:kicad-schematic-clipboard-0005 -->
  `annotation: 'keep' | 'reannotate'` (paste special), placement by
  `at` point (payload origin lands on the cursor) or `dx/dy` offset
  (default 5.08 mm). Every pasted item gets a fresh UUID;
  `instanceRefs` are dropped (per-instance annotation belongs to the
  source sheet instance). Re-annotate assigns first-free references
  sequentially, keeps multi-unit packages together (units sharing a
  reference + libId share the new reference) and never renumbers
  `#`-prefixed power symbols. Keep preserves references exactly and
  reports collisions with the target as warnings. Embedded definitions
  merge into the target when their `libId` is missing there; a copied
  symbol with no definition anywhere is reported, not dropped. Result:
  schematic, new UUIDs, reference map, counts, warnings.
- **Drag keep connections** — `dragSelection(schematic, uuids, dx, dy)` <!-- req:kicad-schematic-clipboard-0006 -->
  moves the selection (symbols/wires/labels/junctions/no-connects) and
  stretches every unselected wire touching a moved anchor (selected
  symbol pins, selected wire points, selected label/junction/no-connect
  positions): coincident wire points follow the delta and an elbow is
  inserted wherever a stretched segment would leave its original
  horizontal/vertical run, so orthogonal wiring stays orthogonal.
  Unselected junctions/labels/no-connects sitting on a moved anchor
  follow it. Result reports stretched wire UUIDs and followed counts.
  Zero delta is an identity no-op.

## Server (auto-MCP `kicad.schematicClipboard.*`) <!-- req:kicad-schematic-clipboard-0007 -->

`copy`, `cut`, `parse` (text → payload summary), `paste` <!-- req:kicad-schematic-clipboard-0008 -->
(schematic + clipboard text + annotation mode + placement), `drag`
(schematic + uuids + delta). Bounded zod inputs over the pure engine;
the client echoes the same engine for latency, the procedures are the
authoritative surface for agents.

## Panel <!-- req:kicad-schematic-clipboard-0009 -->

Schematic Edit sidebar section gains a Clipboard block (EN/CS/SK <!-- req:kicad-schematic-clipboard-0010 -->
`pcbClipboard.*`, no secondary header): Copy / Cut / Paste buttons,
paste-special annotation toggle (keep / re-annotate), paste lands at
the canvas cursor, status line with counts + warnings. Copy/cut write
the payload text to the system clipboard (cross-sheet/project) and to
a per-account localStorage slot (fallback when clipboard read is
refused); paste prefers the system clipboard text and falls back to
the slot. Canvas keys: Ctrl/Cmd+C/X/V copy/cut/paste, Ctrl/Cmd+D
duplicate (existing command), registered in the PCB command catalogue
(`kicad.schematic.copy/cut/paste`, rebindable, context-menu entries on
symbol/wire/label/canvas). Symbol dragging now drags the whole
selection when the grabbed symbol is part of it, from the drag-start
snapshot through `dragSelection`, so attached wires stretch live and
one named history step ("Drag selection") lands on release.

## Verification <!-- req:kicad-schematic-clipboard-0011 -->

Unit tests `.dev/tests/unit/kicad-schematic-clipboard.test.ts`; smoke checks in `.dev/scripts/kicad-smoke.ts`. <!-- req:kicad-schematic-clipboard-0012 -->

## Preserved contract detail (former plan: kicad-schematic-clipboard.md; disposition: preserved) <!-- req:kicad-schematic-clipboard-0013 -->

Contract detail from the former plan that the rows above do not carry <!-- req:kicad-schematic-clipboard-0014 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for parity §2 "Canvas and navigation" remainder (435 checked / <!-- req:kicad-schematic-clipboard-0015 -->
96 open on slice 42, which built the schematic canvas): the three
unchecked editing items — copy/paste within sheet, across sheets and
across projects; paste special (keep annotation / re-annotate pasted
symbols); move/drag keeping wire connections (rotate/mirror already
live, slice 26). Existing partials: `copySelection` duplicates in-place
with a `keepAnnotation` option (slice 26), symbol drag moves the symbol
only and breaks its wires. No new dependencies, no profile special
cases; engine pure, panel renders, procedures auto-MCP. Stacked on
slice 42 tip (`agent/pcb-parity-slice42`, unmerged) so slices 37–43
land whole.
