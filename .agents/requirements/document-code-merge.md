# Document requirements — Document + Code merge <!-- req:document-code-merge-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-code-merge-0002 -->
parity state and open clauses live in [document.md](document.md)
(Document app modes). No profile special cases.

Decision: merge the Document and Code tabs into one Document app. <!-- req:document-code-merge-0003 -->

## Model <!-- req:document-code-merge-0004 -->

- One app panel: `document`. The standalone Code app panel (`editor`) <!-- req:document-code-merge-0005 -->
  leaves `PANEL_IDS`, pinned defaults, profile pinned lists, the new-tab
  menu, prefetch and the MCP panel catalogue.
- The Document app has two app modes, switched from the titlebar <!-- req:document-code-merge-0006 -->
  toolbar / View menu (no in-panel header):
  - `rich` — the existing Document workspace (WYSIWYG/Typst/LaTeX/ <!-- req:document-code-merge-0007 -->
    Markdown/PDF modes, templates, empty state).
  - `code` — the former Code panel's untitled Monaco buffer <!-- req:document-code-merge-0008 -->
    (`UntitledCodeEditor`, localStorage draft, Save As opens the saved
    file's tab).
- Mode persists per browser in localStorage `dockflow-document-app-mode` <!-- req:document-code-merge-0009 -->
  (`rich` | `code`); junk values resolve to `rich`
  (`resolveDocumentAppMode`).
- Per-file code tabs keep their internal ids (`editor:<path>`, Monaco, <!-- req:document-code-merge-0010 -->
  LSP, preview-tab semantics) and per-file document tabs keep
  `document:<path>`; both are file tabs of the one Document app, opened
  by file type as before. Window rules globbing `editor:*` keep working.

## Migration <!-- req:document-code-merge-0011 -->

- Saved layouts containing the legacy `editor` panel restore through the <!-- req:document-code-merge-0012 -->
  `editor` Dockview component alias, which renders the Document app in
  `code` mode; the tab title resolves to Document.
- Pinned-panel lists migrate `editor` → `document`, deduped, order <!-- req:document-code-merge-0013 -->
  preserved (`migratePinnedPanels`, applied in settings merge); profile
  data ships `document` directly.
- Start-panel / open-by-id paths that named `editor` fall through to the <!-- req:document-code-merge-0014 -->
  Document app via the alias; new code surfaces `document` only.

## Verification <!-- req:document-code-merge-0015 -->

- Unit: mode resolution + pinned migration. <!-- req:document-code-merge-0016 -->
- Build touched panels; headless: one Document entry in pinned/new-tab, <!-- req:document-code-merge-0017 -->
  mode switch rich ⇄ code, legacy `editor` layout restores as Document
  code mode, code file tab still opens.
