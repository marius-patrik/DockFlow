# Blender parity slice 25 — shader node groups (§8)

Status: implemented 2026-12-27 (see `.agents/notes/plans/blender-editor.md`
slice 25). No new dependencies; no profile special cases.

## Contract

- Scene document gains `nodeGroups: BlenderNodeGroup[]` data-blocks
  (absent on older scenes): `{ id, name, description?, fakeUser,
  linked?: { source }, interface: { inputs, outputs }, tree }`.
  Interface sockets are `{ name, type, default?, tooltip?, panel?,
  min?, max? }` with type `shader|color|float|vector`; names are
  unique per side, defaults are socket values (shader sockets carry
  no default). The group tree is an ordinary shader tree containing
  one `groupInput` and one `groupOutput` node whose sockets are the
  interface (inputs node outputs = interface inputs; outputs node
  inputs = interface outputs).
- A material (or group) tree instantiates a group with a `group`
  node: `props.groupId` names the data-block; the node's sockets are
  the group's interface, resolved dynamically everywhere sockets are
  validated, edited or evaluated (`shaderNodeDefFor`). Instance
  input values live in `node.inputs` like any node; unlinked inputs
  use the interface default (clamped to min/max for floats).
- Evaluation flattens instances recursively
  (`expandShaderTree` in `packages/client/src/lib/blender/node-groups.ts`) before the
  slice-22 evaluator runs, so viewport, preview, glTF and baking see
  group results with no evaluator changes. Nesting is allowed; a
  group that (transitively) contains itself, a missing group, or
  nesting deeper than 16 expands to nothing (its outputs fall back
  to interface defaults downstream) instead of recursing forever.
  A muted group instance bypasses first-compatible input → output,
  matching muted-node semantics.
- Operators (`nodeGroupOperator`, auto-MCP): `createFromSelection`
  (selected material nodes become a group; boundary links become
  interface sockets, instance rewired in place), `createEmpty`,
  `addInstance`, `ungroup` (expand one instance inline),
  `duplicate`, `makeSingleUser` (instance gets its own copy),
  `rename`, `delete` (refused while used), `purgeUnused` (fake-user
  groups survive), `toggleFakeUser`, `interface` (add/remove/rename/
  move socket, set default/tooltip/panel/min/max — renames rewrite
  instance values, instance links and group in/out links),
  `treeOperator` (any slice-22 graph operator inside the group,
  except reset), `export` / `import` (JSON asset
  `dockflow-node-group` v1; import mode `append` makes it local,
  `link` marks it linked to a source name — linked groups refuse
  edits until `makeLocal`), `makeLocal`.
- Users are counted across material trees and nested group trees.
  Editing a group changes every instance (shared data-block).
- Persistence: `nodeGroups` rides in the scene document JSON;
  `documentInput` zod accepts it bounded (≤256 groups), panel saves
  never strip it. Normalisation is junk-tolerant: duplicate ids/
  socket names dropped, dangling instance references kept as nodes
  but expand to nothing, group trees normalised with the full group
  set so nested instances keep their links.
- Panel: Node groups section in Material properties — group list
  with user counts, create-from-selected / create-empty, add
  instance, ungroup / make-single-user for a selected instance,
  rename/duplicate/delete/purge/fake-user, interface socket editor
  (add/remove/rename/default/tooltip/panel), group tree node list
  with add/remove, export/import JSON. Selected group instances
  show their interface inputs in the node inspector.

## Honest partials

- Canvas drag-link node editor remains (link pickers, as slice 22);
  group editing uses the same list/inspector machinery.
- Linked groups record their source name; re-linking/reloading from
  an external file or another scene is not wired (import JSON is
  the transport).
- Asset-browser thumbnails for groups remain (§1 asset browser);
  export/import JSON covers append/link transport.
