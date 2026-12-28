# Vector slice 36 — §22 Web/Export completion

Contract: close the four open §22 boxes honestly.
- Slices: slice-tool drag model (normalise any drag direction, snap to
  guides/artboard edges, minimum size, Illustrator numbering), divide
  slice, slice options edit, auto-slices complementing user slices.
  Canvas drag surface consumes `sliceFromDrag`; panel button creates
  from selection bounds through the same path.
- Save for Web colour table editing: entries with lock state, edit
  colour (locked entries refuse), add/delete, sort by
  hue/luminance/popularity, web-safe snap, nearest-entry remap.
- Hyperlinks to PDF: link annotations from hyperlinked objects and
  slices with page-coordinate flip, PDF annotation dictionaries.
- Batch export progress: job plan with per-item state machine
  (queued/running/done/failed/cancelled), percent + byte progress,
  cancel remaining.
Server: `illustrator.webDepthCatalogue` / `webDepthOp` (auto-MCP).
Panel: ExportPanel "Web depth" section. Tests:
`tests/unit/vector-web-depth.test.ts`.
Form follows function.
