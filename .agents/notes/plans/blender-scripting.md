# Blender Scripting, Python-API Equivalent & Add-ons — slice 36 (§18)

Compound boxes in `.agents/notes/parity/blender.md` §18 stay unchecked until
every clause is verified end-to-end (standing convention); §18 lines
are annotated with what this slice lands. No new dependencies: the
interpreter, registry and add-on manager are hand-written pure
TypeScript, shared client/server, executed server-side.

## Model (`document.scripting`, optional, old scenes valid)

- Texts: script data-blocks (name, source, auto-run, trusted,
  registered flag), active text, info log, headless job records.
- Registry: script-defined operators/panels/menus/UI lists/property
  groups/gizmo groups (label, region, typed properties, poll
  expression), app handlers (event + text + function, persistent),
  timers (interval, next run, repeat), keymaps with bindings.
- Add-ons: bundled parity catalogue (Rigify, Node Wrangler, …) plus
  installed add-ons (version, category, enabled, preferences,
  repository); extension repositories with a local index.
- Driver custom functions (name + expression), per-object custom
  properties, console history + persisted JSON namespace variables.
- Trust: auto-run master switch, run-on-load preference, trusted
  text ids. Sandbox limits: step cap, output-line cap, timeout ms.

## Engine (`src/lib/blender/scripting.ts` + `scripting-interpreter.ts`)

- `normalizeScripting(document)` junk-tolerant, identity-stable.
- Sandboxed interpreter for a Python subset (assignments, augmented
  assignment, if/elif/else, for/while with caps, def/return,
  closures, lists/tuples/dicts, indexing, attribute access, kwargs,
  string/number/bool literals, `import bpy` / `import math` only).
  No host objects are reachable: values are numbers, strings,
  booleans, null, arrays, plain records, script closures and the
  `bpy` facade. Step cap + output cap bound every run.
- `bpy` facade mirroring Blender: `data` (objects/materials/texts
  collections with name lookup), `context` (scene frame range,
  active/selected objects, mode), `ops` (mesh primitive add,
  object delete/select-all/duplicate, transform translate, scene
  frame set, script-registered operators by idname), `types` /
  `props` (property-definition constructors with validation),
  `utils` (register/unregister class, register keymap, user
  resource path), `path` (abspath/basename), `app` (version,
  handlers, timers register). Object wrappers expose
  name/location/rotation_euler/scale/hide_viewport/type and custom
  properties via `obj["key"]`.
- Console evaluation shares the interpreter; the namespace persists
  JSON-safe variables and reports names for inspection; autocomplete
  completes `bpy.*` paths and namespace names by prefix.
- Text tools: syntax-highlight tokeniser, find/replace with count.
- Templates: operator, panel, add-on, driver function, custom node,
  gizmo, keymap — generated source that runs in the interpreter.
- Add-on/extension manifests: JSON parse + validation (id shape,
  semver, permission allowlist, platforms), install/update/remove,
  enable/disable, category + text search.
- Node Wrangler core over the active material node tree: preview
  node flag, frame-selected bounds, mix-node insert, lazy connect,
  reload images, blend-type cycling, texture setup plan.
- API documentation catalogue (path/kind/description/example) with
  substring search; handler firing and timer ticking re-enter the
  interpreter against the stored text.

## Procedures (auto-MCP)

`blender.scripting` (state + catalogue), `blender.scriptingEvaluate`
(registry/add-on/console readouts, API search, completions),
`blender.scriptingOperator` (text CRUD, run text/console, register,
template insert, find/replace, add-on install/enable/remove/search,
extension validate, handler fire, timer tick, node-wrangler ops,
driver-function register/evaluate, trust toggles, headless job).

## Panel

Scripting sidebar section: text list + editor textarea with line
count, run/register/template/find-replace controls, console input +
info log, add-on list with enable toggles and search, API search
readout. EN/CS/SK strings under `blenderScripting`.

## Honest partials

Full CPython/`bpy` binary compatibility, downloading add-ons from
remote repositories, executing third-party add-on code, and the
dedicated Scripting workspace layout (§19) remain; the interpreter,
registry, trust gate, add-on/extension management model and Node
Wrangler core are real over scene data.
