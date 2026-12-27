# Image slice 22 — Scripting / Plugin API surface (§37)

Contract for parity §37. No new dependencies, no profile special cases.
Compound boxes stay unchecked until every clause verifies.

## Shape

- `src/lib/image-scripting.ts` — pure catalogue + plugin lifecycle:
  - `SCRIPT_API_VERSION` (`1.0.0`); plugin manifests declare `apiVersion`
    (major must match) and `permissions` from the allowlist
    `document.read | document.write | selection.write | export | panel |
    automation`. Kind requirements: filter/automation need
    `document.write`, file-format needs `export`, panel needs `panel`.
    Legacy manifests (slice 11, no apiVersion/permissions) normalise to
    apiVersion `1.0.0` with the kind's required permissions granted, so
    existing plugins keep running.
  - Catalogue areas: application, document, layer, selection, channel,
    path, guides/artboards, history/layer comps, metadata, events,
    plugins, generator/droplet. Each member is data: name, kind
    (property/method), detail, honest status (`available`/`status`),
    backing procedure where one exists. Diacritics-folded search.
  - Lifecycle as pure ops over the plugin list: install (refuses
    duplicate id), update (refuses same/older version), remove,
    enable, disable. Version compare is numeric semver-ish.
- `src/server/image-scripting.ts` — server engine:
  - `runImageScript(doc, script, extras)` — the slice-11 sandbox
    (node:vm, no host objects, 2 s timeout, 100k script cap, 500 op
    cap) with the full object model defined inside the context:
    `app` (version/apiVersion, documents, activeDocument, fonts,
    preferences, foreground/background colour, executeAction),
    `document` (geometry, resolution, colour mode/depth/profile,
    layers + activeLayer + `layer(name)`, channels, paths, guides,
    artboards, historyStates, layerComps, metadata, selection),
    layer objects (kind/bounds/opacity/fill/blend/locked/clipped/
    colour label/mask/smart-filter count/text/shape/adjustment type +
    rename/remove/duplicate/setters/applyFilter), selection object
    (bounds, select rect/ellipse/all/none, invert, expand, contract,
    feather, fill, stroke, clear, copy, cut, paste, save/load channel),
    channel objects (component + alpha; load as selection, delete),
    path objects (points, delete, to selection). Scripts record
    declarative ops; the server applies them to a clone, so a failing
    script or plugin leaves the document byte-identical (crash
    isolation). Bounds are computed server-side from layer alpha.
  - Document model gains `guides`, `artboards`, `channels` (alpha),
    `metadata` — persisted inside the document JSON like every other
    slice's state.
  - `runPlugin` enforces enabled + permissions before applying steps;
    failures return `{ ok: false, error }` with the untouched document.
  - `verifyScriptApi()` — deterministic fixture document; one probe
    script per catalogue area asserting real outcomes (object reads,
    layer/selection/channel/path/guide/artboard/metadata writes,
    event binding resolution, plugin install/update/remove/permission
    denial/crash isolation, generator naming + droplet preset).
- Procedures (auto-MCP): `image.scriptApiCatalogue`,
  `image.verifyScriptApi`, `image.scriptApiProbe`,
  `image.pluginLifecycle`. `runScript` now passes the account's
  document list + fonts into `app`; `registerPlugin`/`runPlugin` use
  the v2 manifest + permission gate.
- Panel: `ScriptingSection` — catalogue search + area picker, verify-all
  evidence, plugin list with enable/disable/remove and permission
  readout. Script editing/running stays in Actions & automation.

## Honest scope

- Plugins are declarative (steps/format/panel descriptor) and sandboxed;
  native/UXP plugin code is stated status, as in §21/§31.
- `app.batch` / generator asset pipeline run through the existing
  `batchProcess`/`runDroplet` procedures (catalogue points at them);
  scripts record the request in the operation log.
- History states are readable (edit log + snapshots); jumping history
  from a script is status (panel/procedure surface owns it).
