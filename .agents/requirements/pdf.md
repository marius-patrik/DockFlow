# PDF viewer requirements <!-- req:pdf-0001 -->

The PDF viewer renders and annotates PDFs inside the document panel: <!-- req:pdf-0002 -->
page rendering with pdf.js, outline and annotation sidebar, text
search with match stepping, highlight and sticky-note annotations,
form fill, zoom modes (fit width, fit page, stepped scale), rotation,
invert colours, presentation mode, download and print. Server-side
PDF procedures (`pdf.*` in the tRPC inventory) own upload, merge,
split and annotation persistence; this file owns the viewer surface.

## Shortcuts <!-- req:pdf-0003 -->

Every shortcut label shown in the viewer menus is bound. The <!-- req:pdf-0004 -->
canonical catalogue is `PDF_SHORTCUTS`; the commands inventory
enumerates the same rows with their bindings and handler.

- [x] Print PDF (mod+p) — prints the loaded document <!-- req:pdf-0005 -->
- [x] Highlight selection (mod+shift+h) — highlights the current text selection <!-- req:pdf-0006 -->
- [x] Add sticky note (mod+shift+n) — arms note placement; the next page click places the note <!-- req:pdf-0007 -->
- [x] Zoom in (mod+=) and zoom out (mod+-) — stepped scale change <!-- req:pdf-0008 -->
- [x] Rotate (mod+shift+r) — rotates pages by 90 degrees <!-- req:pdf-0009 -->
- [x] Presentation mode (mod+shift+p) — fullscreen presentation; the shifted binding wins over print <!-- req:pdf-0010 -->
- [x] Search in document (mod+f) — opens the search bar and focuses its input <!-- req:pdf-0011 -->
- [x] Page navigation keys — PageDown/PageUp, arrows and space in presentation, Home/End, Escape clears note placement and search <!-- req:pdf-0012 -->
- [ ] PDF commands in the global palette/keybinding registry — Remaining: viewer shortcuts are panel-scoped key handling only; they do not register as global commands, so they cannot be rebound in keybindings settings or run from the palette <!-- req:pdf-0013 -->
