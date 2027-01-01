# CAD history depth — contract (Fusion parity §9, slice 34) <!-- req:cad-history-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:cad-history-depth-0002 -->
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §9. No new dependencies,
no profile special cases, server processing with panel echo, every
procedure auto-MCP under `cad.history.*`.

## Model additions (all optional/defaulted, old designs parse) <!-- req:cad-history-depth-0003 -->

- `CadDesign.historyCapture?: boolean` — false = direct modelling <!-- req:cad-history-depth-0004 -->
  (do-not-capture); absent/true = parametric timeline capture.
- `CadDesign.capturedPositions?: CadCapturedPosition[]` — capture- <!-- req:cad-history-depth-0005 -->
  position timeline entries `{id,name,instanceId,transform,atIndex}`.
- `CadDesign.baseFeature?: CadBaseFeature` — imported-geometry base <!-- req:cad-history-depth-0006 -->
  feature record `{id,name,source,format}` heading the timeline.
- `CadParameter.componentId?: string` — owning component for the <!-- req:cad-history-depth-0007 -->
  parameters-table component filter (absent = root).
- `CadParameter.link?: {source:string, cell:string}` — linked <!-- req:cad-history-depth-0008 -->
  spreadsheet cell; sync applies server-supplied sheet values.
- `CadComponentInstance.configurationId?: string` — variant chosen <!-- req:cad-history-depth-0009 -->
  when a configured instance was inserted.

## Engine `plugins/cad/functions/history-depth.ts` (pure) <!-- req:cad-history-depth-0010 -->

- `featureDependencies(design)` — feature id → referenced feature <!-- req:cad-history-depth-0011 -->
  ids, found by scanning stored inputs (sketch/plane/section/host
  references and any id-valued field), never the feature itself.
- `reorderFeature(design, id, toIndex)` — dependency-checked move; <!-- req:cad-history-depth-0012 -->
  throws naming every blocker (dependency that would land after,
  dependent that would land before). Marker follows the feature.
- `deletePreview(design, id)` — dry-run of delete-with-healing: <!-- req:cad-history-depth-0013 -->
  healed list + dependent features, for the pre-delete prompt.
- `featureEditFields(feature)` / `applyFeatureEdit(design,id,values)` <!-- req:cad-history-depth-0014 -->
  — typed stored-input model (number/string/boolean/tuple) for the
  edit-feature dialog; unknown fields and non-finite numbers throw.
- `lostReferences(design)` / `repairReference(design, featureId, <!-- req:cad-history-depth-0015 -->
  field, newId)` — topological-naming repair: dangling sketch/plane/
  section/host references listed, re-picked to an existing feature.
- `timelineEntries(design, componentId?)` — per-component timeline: <!-- req:cad-history-depth-0016 -->
  root or one component's features (sketch ownership + definition
  derive lists) interleaved with captured positions and base feature.
- `capturePosition(design, instanceId, id, name)` — snapshot an <!-- req:cad-history-depth-0017 -->
  instance transform as a timeline entry at the marker.
- `setHistoryCapture(design, capture)` and <!-- req:cad-history-depth-0018 -->
  `convertDirectToParametric(design)` — toggle capture; conversion
  starts history from the current state (marker to end, capture on,
  base feature recorded from current geometry when absent).
- `insertConfiguredInstance(design, configurationId, id, name)` — <!-- req:cad-history-depth-0019 -->
  new instance carrying the variant (definition from the variant's
  component choices, `configurationId` stored for BOM/drawings).
- `syncLinkedParameters(design, values)` — apply sheet values keyed <!-- req:cad-history-depth-0020 -->
  `source!cell`; report updated, missing and unlinked parameters.
- `historyCatalogue()` — operation catalogue for panel/MCP discovery. <!-- req:cad-history-depth-0021 -->

## Server `packages/server/src/cad-history.ts` <!-- req:cad-history-depth-0022 -->

`cad.history.catalogue/dependencies/reorder/deletePreview/ <!-- req:cad-history-depth-0023 -->
editFields/applyEdit/lostReferences/repair/timeline/
capturePosition/convert/insertConfigured/syncLinked` — design
document in, updated document + report out. Auto-MCP.

## Panel <!-- req:cad-history-depth-0024 -->

History section gains: capture toggle + convert button, draggable <!-- req:cad-history-depth-0025 -->
timeline list with dependency-checked drop (blocked drop reports
blockers), selected-feature edit dialog fields, delete with
healing-preview prompt, lost-reference re-pick rows, per-component
timeline selector, capture-position button, configuration
material/appearance + component-choice editors, insert-configured
button, parameters component filter + link cell + sheet sync paste.

## Verification <!-- req:cad-history-depth-0026 -->

Unit tests for every engine operation; cad-smoke slice-34 checks <!-- req:cad-history-depth-0027 -->
incl. MCP tool names; i18n EN/CS/SK for new labels.

## Preserved contract detail (former plan: cad-history-depth.md; disposition: preserved) <!-- req:cad-history-depth-0028 -->

Contract detail from the former plan that the rows above do not carry <!-- req:cad-history-depth-0029 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### CAD history depth (Fusion parity §9, slice 34) <!-- req:cad-history-depth-0030 -->

Contract for closing the §9 remainder that slice 8 left partial. <!-- req:cad-history-depth-0031 -->
No new dependencies, no profile special cases, server processing
with panel echo, every procedure auto-MCP under `cad.history.*`.

### Engine `packages/client/src/lib/cad/history-depth.ts` (pure) <!-- req:cad-history-depth-0032 -->

incl. MCP tool names; i18n EN/CS/SK for new labels; Biome clean on <!-- req:cad-history-depth-0033 -->
touched files; bun-build engine/server/panel. Full tsc/headless
under parallel load is the standing caveat.
