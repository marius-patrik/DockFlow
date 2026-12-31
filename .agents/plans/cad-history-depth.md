# CAD history depth (Fusion parity §9, slice 34)

Contract for closing the §9 remainder that slice 8 left partial.
No new dependencies, no profile special cases, server processing
with panel echo, every procedure auto-MCP under `cad.history.*`.

## Model additions (all optional/defaulted, old designs parse)

- `CadDesign.historyCapture?: boolean` — false = direct modelling
  (do-not-capture); absent/true = parametric timeline capture.
- `CadDesign.capturedPositions?: CadCapturedPosition[]` — capture-
  position timeline entries `{id,name,instanceId,transform,atIndex}`.
- `CadDesign.baseFeature?: CadBaseFeature` — imported-geometry base
  feature record `{id,name,source,format}` heading the timeline.
- `CadParameter.componentId?: string` — owning component for the
  parameters-table component filter (absent = root).
- `CadParameter.link?: {source:string, cell:string}` — linked
  spreadsheet cell; sync applies server-supplied sheet values.
- `CadComponentInstance.configurationId?: string` — variant chosen
  when a configured instance was inserted.

## Engine `packages/client/src/lib/cad/history-depth.ts` (pure)

- `featureDependencies(design)` — feature id → referenced feature
  ids, found by scanning stored inputs (sketch/plane/section/host
  references and any id-valued field), never the feature itself.
- `reorderFeature(design, id, toIndex)` — dependency-checked move;
  throws naming every blocker (dependency that would land after,
  dependent that would land before). Marker follows the feature.
- `deletePreview(design, id)` — dry-run of delete-with-healing:
  healed list + dependent features, for the pre-delete prompt.
- `featureEditFields(feature)` / `applyFeatureEdit(design,id,values)`
  — typed stored-input model (number/string/boolean/tuple) for the
  edit-feature dialog; unknown fields and non-finite numbers throw.
- `lostReferences(design)` / `repairReference(design, featureId,
  field, newId)` — topological-naming repair: dangling sketch/plane/
  section/host references listed, re-picked to an existing feature.
- `timelineEntries(design, componentId?)` — per-component timeline:
  root or one component's features (sketch ownership + definition
  derive lists) interleaved with captured positions and base feature.
- `capturePosition(design, instanceId, id, name)` — snapshot an
  instance transform as a timeline entry at the marker.
- `setHistoryCapture(design, capture)` and
  `convertDirectToParametric(design)` — toggle capture; conversion
  starts history from the current state (marker to end, capture on,
  base feature recorded from current geometry when absent).
- `insertConfiguredInstance(design, configurationId, id, name)` —
  new instance carrying the variant (definition from the variant's
  component choices, `configurationId` stored for BOM/drawings).
- `syncLinkedParameters(design, values)` — apply sheet values keyed
  `source!cell`; report updated, missing and unlinked parameters.
- `historyCatalogue()` — operation catalogue for panel/MCP discovery.

## Server `packages/server/src/cad-history.ts`

`cad.history.catalogue/dependencies/reorder/deletePreview/
editFields/applyEdit/lostReferences/repair/timeline/
capturePosition/convert/insertConfigured/syncLinked` — design
document in, updated document + report out. Auto-MCP.

## Panel

History section gains: capture toggle + convert button, draggable
timeline list with dependency-checked drop (blocked drop reports
blockers), selected-feature edit dialog fields, delete with
healing-preview prompt, lost-reference re-pick rows, per-component
timeline selector, capture-position button, configuration
material/appearance + component-choice editors, insert-configured
button, parameters component filter + link cell + sheet sync paste.

## Verification

Unit tests for every engine operation; cad-smoke slice-34 checks
incl. MCP tool names; i18n EN/CS/SK for new labels; Biome clean on
touched files; bun-build engine/server/panel. Full tsc/headless
under parallel load is the standing caveat.
