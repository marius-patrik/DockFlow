# Document requirements — Content Controls (§11) <!-- req:document-content-controls-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-content-controls-0002 -->
parity state and open clauses live in [document.md](document.md)
(§11 Content Controls). No profile special cases.

Word structured document tags for the Document panel: one shared <!-- req:document-content-controls-0003 -->
engine (`packages/client/src/lib/document/content-controls.ts`), an inline atom node
with a React node view in the editor, a Content Controls bar
(Insert → Content controls), design mode, an XML mapping pane, and
`document.contentControls.*` tRPC procedures (auto-projected to MCP).
No new dependencies, no DB schema change (controls live in document
JSON), no profile special cases.

## Model <!-- req:document-content-controls-0004 -->

A control is a plain object; every field is normalised junk-tolerantly <!-- req:document-content-controls-0005 -->
at each boundary (`normalizeContentControl`), unknown keys dropped,
strings/lists capped, nesting depth capped:

<!-- req:document-content-controls-0006 -->

```ts
interface ContentControl {
  id: string;
  kind: 'rich-text' | 'plain-text' | 'picture' | 'combo-box'
      | 'drop-down-list' | 'date-picker' | 'checkbox'
      | 'repeating-section' | 'building-block-gallery' | 'group';
  title: string;            // shown in the control tab / design mode
  tag: string;              // programmatic tag
  value: string;            // text / choice / ISO date / building-block id
  checked: boolean;         // checkbox
  options: Array<{ label: string; value: string }>; // combo/drop-down/gallery
  items: string[];          // repeating-section items
  children: ContentControl[]; // group children (locks propagate)
  pictureSrc: string; pictureAlt: string;
  placeholder: string;      // shown when empty, never exported as content
  lockContent: boolean;     // contents cannot be edited
  lockDeletion: boolean;    // control cannot be deleted
  cannotDelete: boolean;    // Word's separate flag; either blocks deletion
  xmlMapping: string;       // custom-XML path, e.g. /invoice/customer/name
  allowParagraphs: boolean; // plain-text multi-paragraph opt-in
  showAs: 'bounding-box' | 'tags' | 'none'; // appearance, adjustable
  colour: string;           // bounding-box/tag colour, adjustable
}
```

In document JSON a control is an inline atom node <!-- req:document-content-controls-0007 -->
`{ type: 'contentControl', attrs: { control } }`; in HTML it
round-trips as `<span data-content-control="<json>">display</span>`.
The node view edits in place per kind: text/textarea, picture,
combo box (free text + list), drop-down list, date picker, checkbox,
repeating section (add/remove items), building-block gallery
(options seeded from the existing Quick Parts `BUILDING_BLOCKS`),
group (children rendered, group locks propagate to children).

## Engine (`packages/client/src/lib/document/content-controls.ts`) <!-- req:document-content-controls-0008 -->

Pure; the panel, node view and server procedures share it. <!-- req:document-content-controls-0009 -->

- `CONTENT_CONTROL_CATALOGUE` — the 10 kinds with label/description. <!-- req:document-content-controls-0010 -->
- `createContentControl(kind, overrides)` — defaults per kind <!-- req:document-content-controls-0011 -->
  (placeholder, starter options, gallery options from Quick Parts).
- `normalizeContentControl(raw)` — junk-tolerant, recursive. <!-- req:document-content-controls-0012 -->
- `validateContentControl(control)` — per-kind value rules: <!-- req:document-content-controls-0013 -->
  drop-down/gallery membership, combo-box free text, ISO calendar
  date, checkbox state, plain-text single line unless
  `allowParagraphs`, picture reference shape, XML path shape.
- `collectContentControls(doc)` — document order, group children <!-- req:document-content-controls-0014 -->
  included with their parent id.
- `addRepeatingItem` / `removeRepeatingItem` / `setRepeatingItem`, <!-- req:document-content-controls-0015 -->
  `applyGroupLocks` (group lockContent/lockDeletion/cannotDelete
  OR-propagate to descendants).
- XML mapping, in-model: `normalizeXmlMappingPath`, <!-- req:document-content-controls-0016 -->
  `resolveXmlMappings(doc, customXml)` (map → control values),
  `collectXmlMappings(doc)` (control values → map),
  `applyXmlMapping(doc, customXml, direction)` — both ways against a
  document custom-XML value map (`Record<path, string>`).
- Protection: `canEditContentControl(protect, control, action, <!-- req:document-content-controls-0017 -->
  ancestors)` and `canEditLegacyFormField(protect, instruction)`
  reuse `ProtectSettings`/`canEdit` from `review.ts` — form-filling
  mode allows control values + legacy FORMTEXT/FORMCHECKBOX/
  FORMDROPDOWN results; read-only/comments/revisions refuse control
  value edits; lockContent refuses value edits and
  lockDeletion/cannotDelete refuse deletion in every mode.
  `protectionViolation(oldDoc, newDoc, protect)` is the whole-
  document check the editor plugin runs per transaction: in
  form-filling mode only control values and legacy field results may
  differ; read-only allows no change; comments/revisions still
  refuse control value/deletion changes. Bar edits dispatch as
  ordinary transactions, so the plugin gates them too.
- `contentControlTypst(control)` — Typst clause: a <!-- req:document-content-controls-0018 -->
  `#metadata("dockflow-content-control:<encoded>")` marker carrying
  the full model plus the rendered value (placeholder is not
  rendered); the Typst inline parser restores the node, so export
  round-trips. Picture controls render `#image(...)` for non-data
  references.

## Editor <!-- req:document-content-controls-0019 -->

- `ContentControlNode` (`content-control-extension.ts`): inline atom, <!-- req:document-content-controls-0020 -->
  React node view, HTML round-trip via `data-content-control`.
- Content Controls bar (`DocumentContentControlsBar.tsx`): insert <!-- req:document-content-controls-0021 -->
  gallery (10 kinds), properties editor for the selected control
  (title, tag, placeholder, lock content, lock deletion, cannot
  delete, XML mapping, appearance, colour), design-mode toggle,
  XML mapping pane (every mapped control, bind/unbind, value
  preview, sync map → controls and controls → map). EN/CS/SK.
- Design mode: editor class `content-control-design` shows tag/title <!-- req:document-content-controls-0022 -->
  tabs and start/end markers around every control; appearance
  (bounding box / tags / none, colour, placeholder styling) comes
  from the control model + existing theme vars (`--primary`,
  `--muted-foreground`), adjustable per control, no profile branches.
- Protection plugin in `WysiwygEditor.tsx`: `filterTransaction` <!-- req:document-content-controls-0023 -->
  runs `protectionViolation` against the protect settings the Review
  bar persists (`dockflow-document-protect`).

## Server (auto-MCP) <!-- req:document-content-controls-0024 -->

`document.contentControls.catalogue`, `.normalize`, `.collect`, <!-- req:document-content-controls-0025 -->
`.applyXmlMapping`, `.protectCheck`. Pure computation, bounded zod.

## Honest limits <!-- req:document-content-controls-0026 -->

- XML mapping is in-model (custom-XML value map in document JSON); <!-- req:document-content-controls-0027 -->
  docx `customXml` part + SDT (`w:sdt`) round-trip stays §22
  (the parity box stays open).
- Picture control stores the picture reference; no new image <!-- req:document-content-controls-0028 -->
  pipeline (existing picture prepare path is untouched).
- Box 720 (legacy form-field protection interplay) is implemented <!-- req:document-content-controls-0029 -->
  and unit-tested, and stays open in parity until the form-filling
  enforcement is verified in the live editor (stop rule: no false
  green). §9 restrict-editing enforcement boxes likewise stay open.
