# Document requirements — Document and Code are separate apps <!-- req:document-code-merge-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-code-merge-0002 -->
parity state and open clauses live in [document.md](document.md) and
[code.md](code.md). No profile special cases.

Decision: Document and Code are separate app panels; Code is not a <!-- req:document-code-merge-0003 -->
mode inside Document.

## Model <!-- req:document-code-merge-0004 -->

- Two app panels: `document` (rich document workspace) and `code` <!-- req:document-code-merge-0005 -->
  (Monaco code editor with an untitled buffer; Save As opens the
  saved file's tab).
- Both appear in the canonical panel catalogue, pinned defaults and <!-- req:document-code-merge-0006 -->
  pinned/new-tab menus, palette, prefetch, the MCP panel catalogue
  and the e2e panel list, derived from the one catalogue definition.
- Document's View menu Code entry opens the Code panel; Document <!-- req:document-code-merge-0007 -->
  itself always opens in the rich workspace.
- The Code panel opens an untitled Monaco buffer immediately, with <!-- req:document-code-merge-0008 -->
  the draft kept in localStorage until Save As writes it to a path.
- Per-file code tabs keep their internal ids (`editor:<path>`, Monaco, <!-- req:document-code-merge-0010 -->
  LSP, preview-tab semantics) and per-file document tabs keep
  `document:<path>`; both are opened by file type as before. Window
  rules globbing `editor:*` keep working.

## Migration <!-- req:document-code-merge-0011 -->

- Saved layouts containing the legacy `editor` panel restore through <!-- req:document-code-merge-0012 -->
  the `editor` Dockview component alias, which renders the Code app;
  the tab title resolves to Code.
- Pinned-panel lists migrate `editor` → `code`, deduped, order <!-- req:document-code-merge-0013 -->
  preserved (`migratePinnedPanels`, applied in settings merge).
- Start-panel and open-by-id paths that named `editor` open the Code <!-- req:document-code-merge-0014 -->
  app; new code surfaces `code` only.

## Verification <!-- req:document-code-merge-0015 -->

- Unit: catalogue exact ID set including `code`, pinned migration, <!-- req:document-code-merge-0016 -->
  palette/help/tutorial coverage for every registered panel.
- Headless: Code entry opens the Monaco panel; Document opens rich; <!-- req:document-code-merge-0017 -->
  legacy `editor` layout restores as Code; code file tab still opens.
