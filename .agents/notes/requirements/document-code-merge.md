# Document requirements — Document + Code merge

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(Document app modes). No profile special cases.

Decision: merge the Document and Code tabs into one Document app.

## Model

- One app panel: `document`. The standalone Code app panel (`editor`)
  leaves `PANEL_IDS`, pinned defaults, profile pinned lists, the new-tab
  menu, prefetch and the MCP panel catalogue.
- The Document app has two app modes, switched from the titlebar
  toolbar / View menu (no in-panel header):
  - `rich` — the existing Document workspace (WYSIWYG/Typst/LaTeX/
    Markdown/PDF modes, templates, empty state).
  - `code` — the former Code panel's untitled Monaco buffer
    (`UntitledCodeEditor`, localStorage draft, Save As opens the saved
    file's tab).
- Mode persists per browser in localStorage `dockflow-document-app-mode`
  (`rich` | `code`); junk values resolve to `rich`
  (`resolveDocumentAppMode`).
- Per-file code tabs keep their internal ids (`editor:<path>`, Monaco,
  LSP, preview-tab semantics) and per-file document tabs keep
  `document:<path>`; both are file tabs of the one Document app, opened
  by file type as before. Window rules globbing `editor:*` keep working.

## Migration

- Saved layouts containing the legacy `editor` panel restore through the
  `editor` Dockview component alias, which renders the Document app in
  `code` mode; the tab title resolves to Document.
- Pinned-panel lists migrate `editor` → `document`, deduped, order
  preserved (`migratePinnedPanels`, applied in settings merge); profile
  data ships `document` directly.
- Start-panel / open-by-id paths that named `editor` fall through to the
  Document app via the alias; new code surfaces `document` only.

## Verification

- Unit: mode resolution + pinned migration.
- Build touched panels; headless: one Document entry in pinned/new-tab,
  mode switch rich ⇄ code, legacy `editor` layout restores as Document
  code mode, code file tab still opens.
