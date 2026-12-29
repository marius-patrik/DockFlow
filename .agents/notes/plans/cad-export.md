# CAD export breadth — contract (Fusion parity §1, slice 23)

Status: built 2026-12-27, merge-pending stacked on slice 22
(import). Parity 407 → 420/718 (13 boxes flipped; DWG and 3D PDF
remain status-annotated inside their compound boxes).

## Scope

§1 Export block, top-down, unified behind one `cad.export.*` router
and one **Export** sidebar section so every format shares selection,
units, refinement and download handling. Formats with a real writer
in the existing stack land as working exports; formats whose writer
is a dependency decision are catalogued with an honest status and
refused plainly (never faked):

- **Working solids**: STEP AP203/AP214/AP242 (OCCT XCAF: assembly
  structure, instance names, per-body colours), IGES (OCCT).
- **Working meshes**: STL binary + ASCII (refinement: surface
  deviation, normal angle, max edge length), 3MF (per-body
  colour/material, units, build items), OBJ + MTL (materials),
  glTF 2.0 (PBR materials, Y-up), USD (USDA text, Z-up,
  metresPerUnit), PLY (vertex colours).
- **Working 2D**: DXF from any sketch (layers per sketch,
  construction layer, `$INSUNITS`), DXF flat pattern from sheet
  metal (OUTLINE / BEND_UP / BEND_DOWN layers, existing engine),
  drawing PDF (existing §14 engine, surfaced here).
- **Working data**: BOM as CSV + XLSX (quantity, material, mass
  each/total, part number), parameters table CSV (design parameters
  + model parameters), CAM setup sheet / tool list (HTML + CSV tool
  list), simulation report PDF (existing §11 engine, surfaced here).
- **Selection + batch**: export selected bodies/components only
  (instance id filter; root body selectable), and batch export —
  each component as a separate file in one ZIP.
- **Status only** (writer decision for the maintainer): SAT/ACIS, Parasolid,
  Fusion archive (.f3d/.f3z with history), DWG (binary; DXF is the
  interchange path), 3D PDF (PRC/U3D writer decision; drawing PDF
  and model glTF/USD today).

## Engine (`packages/client/src/lib/cad/export.ts`, pure)

- `CAD_EXPORT_FORMATS` catalogue: id, label, extension, kind
  (solid/mesh/sketch/data/report/status), writer, status note,
  whether it needs the kernel, whether it supports selection/batch.
- `CadExportBody` — one tessellated body: id, name, colour (sRGB
  hex), material name, positions, indices, mass properties.
- Refinement: `subdivideMeshToMaxEdge` (midpoint subdivision until
  every edge ≤ limit, capped) applied after kernel tessellation at
  the requested deviation/angle.
- Writers: `meshToStlBinary`, `meshToStlAscii`, `bodiesToObj`
  (+ MTL), `bodiesTo3mfModel` (model XML; server zips with the
  existing jszip), `bodiesToGltf` (embedded buffer, PBR),
  `bodiesToUsda`, `bodiesToPly`, `sketchesToDxf` (line/arc/circle,
  arc centre from three points), `bomRows` + `bomToCsv`,
  `parametersTableCsv`, `camToolListCsv`, filename sanitising +
  unit scaling (mm/cm/m/in) for mesh writers.
- Colours resolve from the design appearance/material system
  (body appearance, per-component material's synced appearance);
  names from component instances / root body.

## Kernel (`packages/server/src/cad/kernel.py`)

- `exportStep` gains `schema` (AP203/AP214/AP242), `name`, and
  XCAF writing: each body becomes a labelled, coloured XCAF shape
  so assembly structure, names and colours survive. Assembly and
  selected-instance exports share the path.
- `exportIges` accepts the assembly instance list too.
- New `exportBodies` op: recompute (design or assembly instances)
  and return per-body tessellation at requested
  `deflectionMm`/`angleDegrees` plus per-body mass, so mesh
  writers, BOM mass and batch export share one kernel call.
  Tessellation parameters thread through `tessellate`.

## Server (`packages/server/src/cad-export.ts`, auto-MCP)

`cad.export.*`: `catalogue`, `model` (document + format + options →
file: filename, mime, base64, report), `sketchDxf`, `flatPattern`,
`bom` (csv|xlsx), `parameters`, `batch` (ZIP of per-component
files), `camSetupSheet`, `simulationReport`, `drawingPdf`.
Selection: `instanceIds` filter (empty = all; `__root__` = root
body). Options: `unit`, `stepSchema`, STL `binary`, refinement
(`deviationMm`, `angleDegrees`, `maxEdgeMm`). Host-access is not
required (exports are downloads, not host paths); output size caps
refuse plainly. XLSX via the existing exceljs, ZIP via jszip,
PDF via the existing drawing/simulation engines — no new
dependencies. The router is built by a factory receiving the
design-preparation + study/CAM runners from `cad.ts` so parameter
resolution, sketch solving and assembly expansion stay single-source.

## Panel

New **Export** sidebar section: format picker grouped by kind,
STEP schema / unit / STL binary + refinement fields where relevant,
component selection checkboxes (all selected by default), Export
button (download), batch ZIP button, BOM/parameters/sketch/flat
pattern/report shortcuts, catalogue with status notes. EN/CS/SK
`cadExport.*`.

## Verification

Unit tests (`.dev/tests/unit/cad-export.test.ts`): catalogue status
honesty, STL binary/ASCII round-trip through the import parser,
subdivision edge bound, OBJ/MTL, 3MF model XML, glTF structure +
Y-up transform, USDA, PLY, sketch DXF layers/units/arc, BOM rows +
CSV quoting, parameters table, filename sanitising, unit scaling.
`.dev/scripts/cad-smoke.ts`: kernel `exportBodies` per-instance mass vs
analytic, STEP AP203/AP214/AP242 FILE_SCHEMA + name/colour
presence, selected-instance export volume, MCP names.
