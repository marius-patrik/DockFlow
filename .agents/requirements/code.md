# Code requirements (`code`) <!-- req:code-0001 -->

Status: implemented. The Code app is its own panel, separate from <!-- req:code-0002 -->
Document; the split contract lives in
[document-code-merge.md](document-code-merge.md), and per-file editor
tabs in [editor.md](editor.md).

## Model <!-- req:code-0003 -->

- One app panel: `code`, titled Code, in the canonical panel <!-- req:code-0004 -->
  catalogue after `document`, with its own icon, palette aliases,
  contextual help topic and tutorial.
- Opening Code lands in an untitled Monaco buffer, immediately <!-- req:code-0005 -->
  editable, with the draft kept in localStorage across reloads.
- Save / Save As prompts for a project-relative path, writes through <!-- req:code-0006 -->
  the files API, opens the saved file as an `editor:<path>` tab and
  closes the Code app tab into it.
- The panel is pinned by default and reachable from the pinned rail, <!-- req:code-0007 -->
  new-tab menu, command palette, View → Panels, the MCP panel
  catalogue and Document's View menu Code entry.
- Legacy `editor` layouts, pins, start-panel and open-by-id paths <!-- req:code-0008 -->
  resolve to the Code app.

## Verification <!-- req:code-0009 -->

- Unit: catalogue exact ID set, e2e panel coverage, palette and <!-- req:code-0010 -->
  feature reachability, help/tutorial coverage, pinned migration.
- Headless: Code opens the Monaco untitled buffer; Document opens <!-- req:code-0011 -->
  rich; a code file tab still opens from Explorer.
