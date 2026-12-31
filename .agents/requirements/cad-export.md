# CAD export breadth — contract (Fusion parity §1, slice 23) <!-- req:cad-export-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:cad-export-0002 -->

## Scope <!-- req:cad-export-0003 -->

§1 Export block, top-down, unified behind one `cad.export.*` router <!-- req:cad-export-0004 -->
and one **Export** sidebar section so every format shares selection,
units, refinement and download handling. Formats with a real writer
in the existing stack land as working exports; formats whose writer
is a dependency decision are catalogued with an honest status and
refused plainly (never faked):

- **Working solids**: STEP AP203/AP214/AP242 (OCCT XCAF: assembly <!-- req:cad-export-0005 -->
  structure, instance names, per-body colours), IGES (OCCT).
- **Working meshes**: STL binary + ASCII (refinement: surface <!-- req:cad-export-0006 -->
  deviation, normal angle, max edge length), 3MF (per-body
  colour/material, units, build items), OBJ + MTL (materials),
  glTF 2.0 (PBR materials, Y-up), USD (USDA text, Z-up,
  metresPerUnit), PLY (vertex colours).
- **Working 2D**: DXF from any sketch (layers per sketch, <!-- req:cad-export-0007 -->
  construction layer, `$INSUNITS`), DXF flat pattern from sheet
  metal (OUTLINE / BEND_UP / BEND_DOWN layers, existing engine),
  drawing PDF (existing §14 engine, surfaced here).
- **Working data**: BOM as CSV + XLSX (quantity, material, mass <!-- req:cad-export-0008 -->
  each/total, part number), parameters table CSV (design parameters
  + model parameters), CAM setup sheet / tool list (HTML + CSV tool <!-- req:cad-export-0009 -->
  list), simulation report PDF (existing §11 engine, surfaced here). <!-- req:cad-export-0010 -->
- **Selection + batch**: export selected bodies/components only <!-- req:cad-export-0011 -->
  (instance id filter; root body selectable), and batch export —
  each component as a separate file in one ZIP.
- **Status only** (writer decision for the maintainer): SAT/ACIS, Parasolid, <!-- req:cad-export-0012 -->
  Fusion archive (.f3d/.f3z with history), DWG (binary; DXF is the
  interchange path), 3D PDF (PRC/U3D writer decision; drawing PDF
  and model glTF/USD today).

## Engine (`packages/client/src/lib/cad/export.ts`, pure) <!-- req:cad-export-0013 -->

- `CAD_EXPORT_FORMATS` catalogue: id, label, extension, kind <!-- req:cad-export-0014 -->
  (solid/mesh/sketch/data/report/status), writer, status note,
  whether it needs the kernel, whether it supports selection/batch.
- `CadExportBody` — one tessellated body: id, name, colour (sRGB <!-- req:cad-export-0015 -->
  hex), material name, positions, indices, mass properties.
- Refinement: `subdivideMeshToMaxEdge` (midpoint subdivision until <!-- req:cad-export-0016 -->
  every edge ≤ limit, capped) applied after kernel tessellation at
  the requested deviation/angle.
- Writers: `meshToStlBinary`, `meshToStlAscii`, `bodiesToObj` <!-- req:cad-export-0017 -->
  (+ MTL), `bodiesTo3mfModel` (model XML; server zips with the
  existing jszip), `bodiesToGltf` (embedded buffer, PBR),
  `bodiesToUsda`, `bodiesToPly`, `sketchesToDxf` (line/arc/circle,
  arc centre from three points), `bomRows` + `bomToCsv`,
  `parametersTableCsv`, `camToolListCsv`, filename sanitising +
  unit scaling (mm/cm/m/in) for mesh writers.
- Colours resolve from the design appearance/material system <!-- req:cad-export-0018 -->
  (body appearance, per-component material's synced appearance);
  names from component instances / root body.

## Kernel (`packages/server/src/cad/kernel.py`) <!-- req:cad-export-0019 -->

- `exportStep` gains `schema` (AP203/AP214/AP242), `name`, and <!-- req:cad-export-0020 -->
  XCAF writing: each body becomes a labelled, coloured XCAF shape
  so assembly structure, names and colours survive. Assembly and
  selected-instance exports share the path.
- `exportIges` accepts the assembly instance list too. <!-- req:cad-export-0021 -->
- New `exportBodies` op: recompute (design or assembly instances) <!-- req:cad-export-0022 -->
  and return per-body tessellation at requested
  `deflectionMm`/`angleDegrees` plus per-body mass, so mesh
  writers, BOM mass and batch export share one kernel call.
  Tessellation parameters thread through `tessellate`.

## Server (`packages/server/src/cad-export.ts`, auto-MCP) <!-- req:cad-export-0023 -->

`cad.export.*`: `catalogue`, `model` (document + format + options → <!-- req:cad-export-0024 -->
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

## Panel <!-- req:cad-export-0025 -->

New **Export** sidebar section: format picker grouped by kind, <!-- req:cad-export-0026 -->
STEP schema / unit / STL binary + refinement fields where relevant,
component selection checkboxes (all selected by default), Export
button (download), batch ZIP button, BOM/parameters/sketch/flat
pattern/report shortcuts, catalogue with status notes. EN/CS/SK
`cadExport.*`.

## Verification <!-- req:cad-export-0027 -->

Unit tests (`.dev/tests/unit/cad-export.test.ts`): catalogue status <!-- req:cad-export-0028 -->
honesty, STL binary/ASCII round-trip through the import parser,
subdivision edge bound, OBJ/MTL, 3MF model XML, glTF structure +
Y-up transform, USDA, PLY, sketch DXF layers/units/arc, BOM rows +
CSV quoting, parameters table, filename sanitising, unit scaling.
`.dev/scripts/cad-smoke.ts`: kernel `exportBodies` per-instance mass vs
analytic, STEP AP203/AP214/AP242 FILE_SCHEMA + name/colour
presence, selected-instance export volume, MCP names.
