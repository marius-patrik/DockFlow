# Blender Workspaces, Editors & Customisation — slice 37 (§19)

Compound boxes in `.agents/notes/parity/blender.md` §19 stay unchecked until
every clause is verified end-to-end (standing convention); §19 lines
are annotated with what this slice lands. No new dependencies: the
workspace model, search, theme codec and sync registry are
hand-written pure TypeScript, shared client/server, mutated
server-side. No profile special cases: workspaces are scene data
usable by every profile; Dockflow shell customisation stays in the
general theme/settings system.

## Model (`document.workspaces`, optional, old scenes valid)

- Workspaces: the 15 Blender built-ins (Layout, Modelling,
  Sculpting, UV Editing, Texture Paint, Shading, Animation,
  Rendering, Compositing, Geometry Nodes, Scripting, 2D Animation,
  Motion Tracking, Masking, Video Editing) each with a real editor
  area layout (type + fractional rect), active area, scene pin,
  per-workspace add-on filter, properties tab. User workspaces
  add/duplicate/delete/rename/reorder.
- Editor areas: 23 editor types (3D Viewport … Drivers), split
  (horizontal/vertical), join, swap, duplicate into a new Dockflow
  panel registration, type picker, per-area regions (header, tool
  shelf, sidebar, status bar) with collapse + flip-side.
- Properties tabs: the 14 Blender tabs, context-sensitive — the
  visible set derives from the active object kind (camera/light/
  mesh/…), evaluated server-side.
- Preferences: interface (resolution scale, line width, splash,
  tooltips, Python tooltips, developer extras), theme preset,
  keymap preset, input, navigation, system (memory, undo steps,
  compute device), file paths, save/load, animation, editing,
  viewport, lights, colour-management defaults; interface scaling,
  font size, UI/mono font, hinting, subpixel.
- Theme: colour map over UI/viewport/node/sequencer/graph keys,
  presets (dark/light/high-contrast), JSON + XML import/export
  with validation.
- Studio lights / matcaps library with custom HDR upload entries
  (name + capped data URL, stored in the scene document).
- Quick favourites (Q) per mode; pie menus (shading Z, pivot .,
  orientation ,, snap Shift+S, mode Ctrl+Tab, proportional O,
  transform Alt+Space) with item catalogues; fuzzy search over
  operator/menu/node-add catalogues; tooltips carrying name,
  description, shortcut and Python call (developer extras).
- Status: scene statistics (objects/vertices/faces/triangles),
  active tool hint, running job progress, document memory bytes,
  version, dirty/save/autosave indicators, layout undo/redo
  history (snapshots capped by the undo-steps preference).
- Persistence + sync: the whole model lives in the scene document
  (Postgres per account; the panel echoes it to localStorage like
  the rest of the scene), layout serialize/restore with version,
  and a panel-instance registry with a monotonic revision so
  multiple Dockflow panels on one scene converge (register +
  sync operators report the shared revision).

## Engine (`src/lib/blender/workspaces.ts`)

- `normalizeWorkspaces(document)` junk-tolerant, identity-stable:
  repairs rects (clamped 0..1, positive size), unknown editor
  types, duplicate ids, out-of-range preference numbers, theme
  colours (hex only), caps on every list.
- Built-in workspace layouts, editor/property-tab/pie/search
  catalogues, fuzzy scorer (subsequence + word-boundary bonus),
  tooltip builder, properties-tab context filter, theme
  preset/JSON/XML codec, studio-light library, favourites,
  status-bar evaluation over scene geometry, layout
  serialize/restore, panel sync registry.
- Dockflow integration readout: the panel contract contributions
  this editor makes (titlebar toolbar actions, context-menu
  targets, omnibar commands, sidebar inspector sections) derived
  from the active workspace, so the shell contract is inspectable
  data, not prose.

## Procedures (auto-MCP)

`blender.workspaces` (state + catalogue), `blender.workspacesEvaluate`
(active workspace/area, properties tabs for the active object,
status bar, search + pie + tooltip readouts, integration contract),
`blender.workspacesOperator` (workspace CRUD/reorder/pin/add-on
filter, area split/join/swap/duplicate/type/regions, properties
tab, preferences, theme preset/colour/import/export, studio
lights, favourites, pie invoke, save/autosave marks, layout
undo/redo, panel register/sync, layout restore/reset).

## Panel

Workspaces sidebar section: workspace tabs + add/duplicate/delete/
reorder, area list with type picker + split/join/swap/duplicate +
region toggles, properties-tab readout, preferences controls
(scale/font/tooltips/developer extras), theme preset + export,
quick favourites, pie menu + search readout, status line.
EN/CS/SK strings under `blenderWorkspaces`. The section announces
itself to other panels over `BroadcastChannel` and re-reads the
shared revision; edits still go through the server operator.

## Honest partials

Pixel-identical Blender area chrome (draggable splitters between
areas inside one Dockflow panel), rendering every editor type as a
full editor surface (several map to existing sidebar sections),
and OS-level HDR file decoding remain; the workspace/area/region
model, preferences, theme codec, favourites, pies, search,
tooltips, status, persistence and multi-panel sync registry are
real over scene data.
