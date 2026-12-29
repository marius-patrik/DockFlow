# ADR-0016: Document: Tiptap + Typst backend + pandoc/LaTeX

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

One editor for every file type (docx/md/typ/tex/pdf/html/txt), 'all Word features full parity'. OnlyOffice/Collabora offered; the maintainer chose custom editor + Typst backend, source editing in Typst and LaTeX.

## Decision

Tiptap WYSIWYG + Typst source (Monaco, server-compile preview) + LaTeX/Markdown modes; custom WYSIWYG↔Typst serializer; DOCX/MD/LaTeX/HTML/ODT via server pandoc `--sandbox`; PDF via pdf.js + pdf-lib (forms/merge/split/redact). Parity tracked in `.agents/notes/requirements/document.md`; gaps (exact pagination, track-changes round-trip, mail merge, fields, SmartArt, VBA) stated to the maintainer.

## Consequences

Full control of UX, server-side conversion; parity is a long checklist grind (789 items), not a library install.

## Amendment (2026-12-29)

Parity is deferred under the freeze until PLAN TODO is zero and the maintainer has tested the client; checklist counts live in `.agents/notes/requirements/document.md`, not here.
