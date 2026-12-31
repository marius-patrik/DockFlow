# KiCad placement depth — slice 37 contract <!-- req:kicad-placement-depth-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:kicad-placement-depth-0002 -->

## Model (`packages/client/src/lib/kicad/board.ts`, all optional — old saves parse) <!-- req:kicad-placement-depth-0003 -->

- `FootprintInstance.fields?: Record<string,string>` — custom <!-- req:kicad-placement-depth-0004 -->
  properties beyond Reference/Value; `dnp`, `excludeFromBom`,
  `excludeFromPos`, `excludeFromSim`, `boardOnly` booleans.
  Round-trip: extra `(property …)` nodes + `(attr smd dnp
  exclude_from_bom exclude_from_pos_files exclude_from_sim
  board_only)` atoms (KiCad 9 spelling).
- `Track.locked`, `Via.locked`, `BoardGraphic.locked` — KiCad <!-- req:kicad-placement-depth-0005 -->
  `(locked)` atom on segment/via/gr_* nodes.
- `Board.groups?: BoardGroup[]` — `{uuid, name, members: string[]}` <!-- req:kicad-placement-depth-0006 -->
  (member item uuids: footprints/tracks/vias/graphics/zones).
  Round-trip `(group "name" (uuid …) (members uuid …))`.

## Engine (`packages/client/src/lib/kicad/placement-depth.ts`, pure) <!-- req:kicad-placement-depth-0007 -->

- `setFootprintProperties(board, uuid, patch)` — reference (unique, <!-- req:kicad-placement-depth-0008 -->
  non-empty), value, fields upsert/remove (null deletes), flag
  toggles. Locked footprints refuse property edits except unlock.
- `swapFootprint(board, uuid, template)` / `updateFootprintsFromLibrary <!-- req:kicad-placement-depth-0009 -->
  (board, templates, uuids?)` — template `{libId, pads, courtyard}`;
  keeps uuid/reference/value/fields/flags/x/y/angle/layer/locked/
  symbolPath; pad nets + pad uuids preserved by pad number; report
  per footprint `{reference, fromLibId, toLibId, padsKept, padsAdded,
  padsRemoved, netsDropped}`. Change = different libId, update = same
  libId refreshed geometry; both share the swap core. Locked skipped
  and reported.
- `setItemsLocked(board, uuids, locked)` — any item kind; returns <!-- req:kicad-placement-depth-0010 -->
  per-kind counts + unknown uuids.
- Groups: `createGroup`, `renameGroup`, `deleteGroup`, <!-- req:kicad-placement-depth-0011 -->
  `setGroupMembers`, `moveGroup(dx,dy)`, `rotateGroup(degrees,
  centre?)`, `copyGroup(dx,dy)` — members transform together; locked
  members stay and are reported; copy mints new uuids, footprints get
  next references, tracks/vias/graphics keep nets/layers, new group
  named `<name> copy`. Rotate: footprint angle += degrees, positions
  rotate about group centroid (or given centre), track/graphic
  endpoints rotate, graphic angle += degrees.
- `ratsnestView(board, options)` — modes `all | net | footprint`; <!-- req:kicad-placement-depth-0012 -->
  annotates each line with net-class name, colour (class colour or
  null) and visibility (class `visible:false` hides); footprint mode
  keeps only lines touching that footprint's pads. Net-class lookup
  injected (`netClassOf(netName)`) so the engine stays setup-agnostic;
  server/panel pass `resolveNetClass` from board-setup.
- `courtyardHalos(board, clearance)` — per-footprint courtyard rect + <!-- req:kicad-placement-depth-0013 -->
  halo rect expanded by clearance, plus overlap pairs (courtyard vs
  courtyard, halo vs courtyard) for display/DRC echo.

## Server (`kicad.placement.*`, auto-MCP) <!-- req:kicad-placement-depth-0014 -->

`properties`, `swapFootprint`, `updateFromLibrary`, `setItemsLocked`, <!-- req:kicad-placement-depth-0015 -->
`group` (create/rename/delete/members/move/rotate/copy ops),
`ratsnestView`, `courtyardHalos`. Board input schema gains the new
optional fields so agents round-trip them.

## Panel <!-- req:kicad-placement-depth-0016 -->

Placement section gains (EN/CS/SK `kicadPlacement.*`): reference/value <!-- req:kicad-placement-depth-0017 -->
editors, DNP + exclude toggles, custom field add/remove, libId field +
Change footprint / Update from library (selected + all), Edit in
footprint editor button (opens the existing footprint editor surface
seeded from the board footprint — via callback prop), lock toggles for
selection incl. tracks/graphics, group create/move/rotate/copy/delete
over the multi-selection, ratsnest mode + footprint-local readout,
courtyard halo toggle + overlap count. Board canvas draws halo rects
when enabled and colours ratsnest lines by net class.

Honest scope: library templates come from the bundled <!-- req:kicad-placement-depth-0018 -->
`FOOTPRINT_LIBRARY` + caller-supplied template (panel libId picker);
full library-browser swap uses the same swap core when a template is
supplied. Group membership is flat (KiCad groups can nest via member
group uuids — engine accepts any uuid, nested transform is follow-up).
