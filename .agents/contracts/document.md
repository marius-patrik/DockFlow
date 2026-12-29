---
title: Document contract
status: partial
updated: 2026-12-29
---

# Document

Status: partial (PRD §5.11). One editor for any document file type is
live; Word parity stands at 560/800 in
[requirements/document.md](../requirements/document.md), and parity
work resumes after the client-working freeze (PRD §10). Open gaps
include exact pagination, track-changes round-trip depth, and the
remaining checklist clauses (fields, SmartArt, macros).

## Purpose

The `document` panel edits office documents, source text, and PDFs in
one surface, so a file opens in the mode that fits it and converts
between formats on the server. Form follows function: content fills
the panel, tools register in the chrome.

## Behaviour and interfaces

- Modes: Tiptap WYSIWYG (styles, tables, tasks, images, links, shapes
  and icons, SmartArt, charts, header/footer galleries with page
  numbering, text boxes, Quick Parts, WordArt, drop cap, signature
  line, embedded objects, character/paragraph/list formatting, symbols
  and equations, find/replace, outline, comments, word count), Typst
  source with server-compiled PDF preview, LaTeX, and Markdown, with a
  WYSIWYG↔Typst serializer. Document-type files route here from
  Explorer; per-file document tabs are dynamic tabs.
- PDF mode renders and annotates with pdf.js; form fill, merge, split,
  reorder, and redaction run on the server.
- Templates, page setup with header/footer, and autosave to workspace
  and account. Save runs through the File menu and Cmd+S.
- Tools contribute through the global toolbar (mode and formatting are
  toolbar contributions, focused-target text actions first), the
  omnibar, context menus, and rebindable keybindings; EN/CS/SK
  throughout.

## API, data and persistence

- tRPC `document.*` (`src/server/document.ts`, procedure parts under
  `src/server/document/`): per-user document state CRUD (mode, Tiptap
  JSON, source text, page setup, comments, styles) as the autosave
  target alongside the workspace file, workspace `readFile` /
  `writeFile` / `upload`, `convert`, `compileTypst`, `pdf.*`, and
  `typst.*`. Every procedure is an MCP tool automatically
  (`dockflow_document_*`, ADR-0028).
- Conversion DOCX/MD/LaTeX/HTML/ODT runs server-side through sandboxed
  pandoc; PDF export goes through Typst. Document state persists in
  Postgres (`document_states`) with a localStorage mirror per account,
  through the revisioned save queue (ADR-0027); the newer copy wins on
  sign-in.

## Configuration

`document.*` settings (`settings.yaml`): `document.defaultMode`,
`document.autosave` and `document.autosaveInterval`,
`document.pdfDefaultZoom`, `document.pdfInvertInDarkMode`, and
`document.warnLossyExport`. Page setup, styles, and style sets live in
the document state; appearance follows the shell theme registry.
Every formatting value the panel applies is user-configurable through
these mechanisms, with no profile special cases.

## Invariants and security

- All conversion, compilation, and PDF processing run on the server;
  the client renders and sends edits (ADR-0017).
- File access passes the shared workspace-path guard: requested and
  symlink-resolved targets are both checked, and `.env*`, `.git`,
  `.postgres-data`, and path escapes are refused. Every procedure
  requires a session and is scoped to the signed-in account.
- Lossy exports warn before writing when `document.warnLossyExport`
  is on; autosave never overwrites a newer account copy silently
  (optimistic concurrency in the save queue).

## Verification

`.dev/scripts/document-smoke.ts` exercises conversion, Typst compile, PDF
operations, and state round-trips; `bun run verify` covers unit
tests, format, and screenshots for UI changes. A parity box flips only
when its clause verifies end-to-end in the live client (ADR-0022).

## Links

- Product: [PRD §5.11](../PRD.md); requirements:
  [requirements/document.md](../requirements/document.md)
- Decisions: [ADR-0016 Tiptap + Typst + pandoc](../decisions/0016-document-tiptap-typst-pandoc.md),
  [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0027 save queue](../decisions/0027-async-ownership-save-queue-account-epoch.md),
  [ADR-0028 API as MCP](../decisions/0028-entire-app-api-as-mcp.md)
- Plans: the `document-*.md` slice contracts in
  [notes/plans/](../notes/plans/) (design, layout, arrange, tables,
  charts, fields, references, review, collaboration, content controls,
  file formats, printing, accessibility, and the insert/draw/view
  slices), [server-processing-phase-1](../notes/plans/server-processing-phase-1.md)
- Sibling contracts: [shell.md](shell.md)
