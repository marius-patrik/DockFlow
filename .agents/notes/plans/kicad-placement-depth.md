# KiCad placement depth — slice 37 contract

Status: built (2026-12-27), parity 409/122. Parity: `.agents/notes/requirements/kicad.md` §5
"Placement" remainder — footprint properties (reference/value/fields/
DNP/exclude flags), update footprint from library (per footprint/all),
change footprint keeping position/nets, edit footprint in footprint
editor from board, lock/unlock tracks+graphics (footprints done slice
10), group items moving/rotating/copying as one, footprint-local
ratsnest, ratsnest colour/visibility per net class, courtyard +
clearance halo display. No new dependencies, no profile special cases.

## Model (`packages/client/src/lib/kicad/board.ts`, all optional — old saves parse)

- `FootprintInstance.fields?: Record<string,string>` — custom
  properties beyond Reference/Value; `dnp`, `excludeFromBom`,
  `excludeFromPos`, `excludeFromSim`, `boardOnly` booleans.
  Round-trip: extra `(property …)` nodes + `(attr smd dnp
  exclude_from_bom exclude_from_pos_files exclude_from_sim
  board_only)` atoms (KiCad 9 spelling).
- `Track.locked`, `Via.locked`, `BoardGraphic.locked` — KiCad
  `(locked)` atom on segment/via/gr_* nodes.
- `Board.groups?: BoardGroup[]` — `{uuid, name, members: string[]}`
  (member item uuids: footprints/tracks/vias/graphics/zones).
  Round-trip `(group "name" (uuid …) (members uuid …))`.

## Engine (`packages/client/src/lib/kicad/placement-depth.ts`, pure)

- `setFootprintProperties(board, uuid, patch)` — reference (unique,
  non-empty), value, fields upsert/remove (null deletes), flag
  toggles. Locked footprints refuse property edits except unlock.
- `swapFootprint(board, uuid, template)` / `updateFootprintsFromLibrary
  (board, templates, uuids?)` — template `{libId, pads, courtyard}`;
  keeps uuid/reference/value/fields/flags/x/y/angle/layer/locked/
  symbolPath; pad nets + pad uuids preserved by pad number; report
  per footprint `{reference, fromLibId, toLibId, padsKept, padsAdded,
  padsRemoved, netsDropped}`. Change = different libId, update = same
  libId refreshed geometry; both share the swap core. Locked skipped
  and reported.
- `setItemsLocked(board, uuids, locked)` — any item kind; returns
  per-kind counts + unknown uuids.
- Groups: `createGroup`, `renameGroup`, `deleteGroup`,
  `setGroupMembers`, `moveGroup(dx,dy)`, `rotateGroup(degrees,
  centre?)`, `copyGroup(dx,dy)` — members transform together; locked
  members stay and are reported; copy mints new uuids, footprints get
  next references, tracks/vias/graphics keep nets/layers, new group
  named `<name> copy`. Rotate: footprint angle += degrees, positions
  rotate about group centroid (or given centre), track/graphic
  endpoints rotate, graphic angle += degrees.
- `ratsnestView(board, options)` — modes `all | net | footprint`;
  annotates each line with net-class name, colour (class colour or
  null) and visibility (class `visible:false` hides); footprint mode
  keeps only lines touching that footprint's pads. Net-class lookup
  injected (`netClassOf(netName)`) so the engine stays setup-agnostic;
  server/panel pass `resolveNetClass` from board-setup.
- `courtyardHalos(board, clearance)` — per-footprint courtyard rect +
  halo rect expanded by clearance, plus overlap pairs (courtyard vs
  courtyard, halo vs courtyard) for display/DRC echo.

## Server (`kicad.placement.*`, auto-MCP)

`properties`, `swapFootprint`, `updateFromLibrary`, `setItemsLocked`,
`group` (create/rename/delete/members/move/rotate/copy ops),
`ratsnestView`, `courtyardHalos`. Board input schema gains the new
optional fields so agents round-trip them.

## Panel

Placement section gains (EN/CS/SK `kicadPlacement.*`): reference/value
editors, DNP + exclude toggles, custom field add/remove, libId field +
Change footprint / Update from library (selected + all), Edit in
footprint editor button (opens the existing footprint editor surface
seeded from the board footprint — via callback prop), lock toggles for
selection incl. tracks/graphics, group create/move/rotate/copy/delete
over the multi-selection, ratsnest mode + footprint-local readout,
courtyard halo toggle + overlap count. Board canvas draws halo rects
when enabled and colours ratsnest lines by net class.

Honest scope: library templates come from the bundled
`FOOTPRINT_LIBRARY` + caller-supplied template (panel libId picker);
full library-browser swap uses the same swap core when a template is
supplied. Group membership is flat (KiCad groups can nest via member
group uuids — engine accepts any uuid, nested transform is follow-up).
