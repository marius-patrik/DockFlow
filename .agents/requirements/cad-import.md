# CAD import breadth — contract (Fusion parity §1, slice 22) <!-- req:cad-import-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Proprietary-format status notes are current; remaining CAD import work is tracked in GitHub issues, parity state in [fusion360.md](fusion360.md). <!-- req:cad-import-0002 -->

## Scope <!-- req:cad-import-0003 -->

§1 Import block, top-down. Formats with a real decoder in the existing <!-- req:cad-import-0004 -->
stack land as working imports; formats whose decoder is a dependency
decision are catalogued with an honest status and refused plainly
(never faked):

- **Working**: STEP AP203/AP214/AP242 (OCCT, solids/assemblies), <!-- req:cad-import-0005 -->
  IGES (OCCT `IGESControl_Reader`, surfaces/solids), DXF (2D geometry
  to sketch, layers preserved), SVG (curves to sketch), STL
  (binary + ASCII mesh body), OBJ (mesh body, groups/materials),
  PLY (ASCII + binary mesh body), 3MF (mesh body with
  colour/material data, components + build transforms).
- **Status only** (proprietary formats, decision 2026-12-28: open <!-- req:cad-import-0006 -->
  formats plus LibreDWG, no licensed SDKs): the catalogue
  (`CAD_IMPORT_FORMATS`) carries each status note in-product; the
  table below is the same status for maintainers.

<!-- req:cad-import-0007 -->

| Format | Status | Interchange path today | What unlocks it |
|---|---|---|---|
| SAT/ACIS (.sat) | No ACIS kernel in the stack | STEP | Licensed ACIS kernel decision | <!-- req:cad-import-0032 -->
| Parasolid (.x_t/.x_b) | No Parasolid kernel in the stack | STEP | Licensed Parasolid kernel decision | <!-- req:cad-import-0033 -->
| Fusion archive (.f3d/.f3z) | Proprietary container, no public decoder | STEP export from Fusion | Public decoder or Autodesk SDK decision | <!-- req:cad-import-0034 -->
| Inventor/SolidWorks/CATIA/NX/Creo native | Proprietary native formats, no licensed SDKs | STEP | Commercial translator decision | <!-- req:cad-import-0035 -->
| DWG (.dwg) | LibreDWG dwg2dxf wired server-side; host provisioner installs `tools/libredwg`; CAD sketch import status until a real DWG verifies end to end | DXF (same geometry) | Real-file DWG verification, then sketch wiring | <!-- req:cad-import-0036 -->
| Rhino .3dm | openNURBS not in the stack | STEP/IGES from Rhino | openNURBS/rhino3dm dependency decision | <!-- req:cad-import-0037 -->
| SketchUp .skp | Proprietary container | STL/OBJ/3MF export from SketchUp | SketchUp SDK decision | <!-- req:cad-import-0038 -->
- **Insert component from another design** (linked reference) and <!-- req:cad-import-0008 -->
  **standard-part catalogue** (McMaster-Carr-style parametric
  fasteners generated as features) land in this slice.
  TraceParts-style manufacturer search is catalogued as status
  (needs a provider/API-key decision).

## Model <!-- req:cad-import-0009 -->

Imported geometry is an editable **base feature** in the timeline: <!-- req:cad-import-0010 -->

<!-- req:cad-import-0011 -->

```ts
interface CadImportFeature extends CadSolidFeatureBase {
  kind: 'import';
  format: 'step' | 'iges' | 'stl' | 'obj' | 'ply' | '3mf';
  sourceName: string;
  /** STEP/IGES: source bytes, kernel re-reads on recompute. */
  dataBase64?: string;
  /** Mesh formats: healed, unit-scaled triangle soup in mm. */
  mesh?: { positions: number[]; indices: number[] };
  /** Body/component names + colours from the source file. */
  bodies?: Array<{ name: string; color?: string; material?: string;
                   triangleStart: number; triangleCount: number }>;
  operation: CadBooleanOperation; // new | join | cut | intersect
  unitScale: number;              // source unit → mm, applied
  healed?: boolean;
}
```

DXF/SVG import produces sketch features (one per layer/group when <!-- req:cad-import-0012 -->
layers exist, entities capped), so the sketch stays editable and can
be extruded like any other sketch.

Caps (bounded zod in `cad-input.ts`, so panel saves keep imports): <!-- req:cad-import-0013 -->
source base64 ≤ 96 MB in the procedure, ≤ 32 MB stored in a feature;
mesh ≤ 150k triangles stored (binary base64); sketch entities ≤ 20k per import. Document bound raised 4 → 16 MB for import payloads.

## Engine (`plugins/cad/functions/import.ts`, pure) <!-- req:cad-import-0014 -->

- `CAD_IMPORT_FORMATS` catalogue: extension, kind <!-- req:cad-import-0015 -->
  (solid/sketch/mesh/status), decoder, status note.
- `detectImportFormat(fileName, bytes)` — extension + magic sniff <!-- req:cad-import-0016 -->
  (STEP header, IGES start section, binary STL size check, ZIP for
  3MF, `<svg`, DXF `SECTION`).
- Parsers: `parseDxf` (LINE/LWPOLYLINE/POLYLINE/CIRCLE/ARC/ELLIPSE/ <!-- req:cad-import-0017 -->
  SPLINE-as-polyline/POINT, `$INSUNITS`, layers), `parseSvg`
  (path M/L/H/V/C/S/Q/T/A/Z flattened, rect/circle/ellipse/line/
  polyline/polygon, transforms, width/viewBox units),
  `parseStl`, `parseObj` (groups, usemtl), `parsePly`
  (ascii/binary LE/BE, vertex colours), `parse3mfModel`
  (objects/components/build, basematerials colours; server unzips
  with the existing jszip dependency).
- `analyseMesh` — bbox, signed volume, area, centroid, watertight <!-- req:cad-import-0018 -->
  (open-edge count), degenerate count.
- `healMesh` — weld vertices (tolerance), drop degenerates, <!-- req:cad-import-0019 -->
  reorient inward shells (negative volume flips), report what changed.
- `importUnitScale(unit)` — mm/cm/m/in/ft → mm; detection from <!-- req:cad-import-0020 -->
  DXF `$INSUNITS`, SVG width unit, 3MF `unit` attribute; override wins.
- `standardPartCatalogue` + `standardPartDesign` — parametric <!-- req:cad-import-0021 -->
  socket-head cap screw / hex bolt / hex nut / washer / dowel pin
  generated as ordinary features (primitive + hole + pattern), so a
  catalogue part is editable, not a dumb solid.

## Kernel (`packages/server/src/cad/kernel.py`) <!-- req:cad-import-0022 -->

- `importIges` op beside `importStep`; both share the shape-result <!-- req:cad-import-0023 -->
  path. `apply_feature` handles `kind: 'import'`: STEP/IGES bytes →
  OCCT shape; mesh → sewn shell, solid when closed
  (`BRepBuilderAPI_Sewing` + `MakeSolid`, orientation fixed), then
  the feature's boolean operation against the current body.
- Heal/stitch option maps to sewing tolerance + `ShapeFix_Shape` <!-- req:cad-import-0024 -->
  for STEP/IGES when requested.

## Server (`packages/server/src/cad-import.ts`, auto-MCP) <!-- req:cad-import-0025 -->

`cad.import.*`: `catalogue`, `inspect` (detect + parse + report, <!-- req:cad-import-0026 -->
no document change), `intoDesign` (document + file + options →
new document with base feature / sketch / component definition +
instance), `insertComponent` (linked reference to another saved
design), `standardParts`, `insertStandardPart`. Host-access is not
required (uploads are bytes, not host paths); size caps before parse.

Options: `target: 'base-feature' | 'new-body' | 'new-component' | <!-- req:cad-import-0027 -->
'new-design'`, `unit: 'auto' | 'mm' | 'cm' | 'm' | 'in' | 'ft'`,
`heal: boolean`, `stitchToleranceMm`, `operation`.

## Panel <!-- req:cad-import-0028 -->

New **Import** sidebar section: file picker (all catalogue <!-- req:cad-import-0029 -->
extensions), detected format + report readout (bodies, triangles/
entities, bbox, volume, watertight, units), target/unit/heal
options, Import button; insert-component picker over saved designs;
standard-part picker with size fields. EN/CS/SK `cadImport.*`.

## Verification <!-- req:cad-import-0030 -->

Unit tests (`.dev/tests/unit/cad-import.test.ts`): detection, every <!-- req:cad-import-0031 -->
parser on generated fixtures, heal/analyse invariants, unit scales,
DXF/SVG sketch output, 3MF colour/component transforms, standard
parts. `.dev/scripts/cad-smoke.ts`: IGES round-trip through the kernel,
mesh base feature recompute + downstream extrude join, MCP names.
