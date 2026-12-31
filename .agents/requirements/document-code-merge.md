# Document requirements — Document and Code are separate apps

Status: implemented. Supersedes the earlier Document + Code merge
decision (Patrik, 2026-12-31: no way to open the code editor, so Code
is a separate app again).

## Model

- Two app panels: `document` (rich document workspace) and `code`
  (Monaco code editor, untitled buffer, Save As opens the saved file).
- Both appear in `PANEL_IDS`, pinned/new-tab menus, prefetch, the MCP
  panel catalogue and e2e panel list, derived from the canonical
  panel registry.
- Document's View menu Code entry opens the Code panel; Document
  itself always lands in rich mode.
- Per-file code tabs keep `editor:<path>` ids and per-file document
  tabs keep `document:<path>`; routing by file type is unchanged.

## Migration

- Saved layouts with legacy `editor` panel restore as the Code app.
- Pinned-panel lists migrate `editor` → `code`, deduped, order
  preserved (`migratePinnedPanels`).

## Verification

- Unit: catalogue exact ID set including `code`, pinned migration.
- Headless: Code entry opens Monaco panel; Document opens rich.
