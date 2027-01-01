# Plan + contract: Slide app (PowerPoint parity) <!-- req:slide-app-0001 -->

Preserved contract detail (former plan: slide-app.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:slide-app-0002 -->

the maintainer chose custom Slide editor + PptxGenJS export + pptx parser import <!-- req:slide-app-0003 -->
(2026-12-27). Checklist: `.agents/requirements/slide.md` (596 items).

## Contract <!-- req:slide-app-0004 -->

Deck model (`plugins/slide/functions/slide-model.ts`, shared client/server, zod-validated): <!-- req:slide-app-0005 -->
`SlideDeck { title, widthIn, heightIn, theme, footerText, showSlideNumber,
showFooter, showDate, slides[] }`,
`Slide { id, background, notes, layout, hidden, transition, shapes[] }`,
`SlideShape { id, kind, x,y,w,h (inches), rotation, flipH/V, name, role,
text, fontFamily, fontSize, bold, italic, underline, strike, lineHeight,
color, fill, lineColor, lineWidth, dash, opacity, align, valign, hyperlink,
altText, locked, hidden, animation, table?, chart?, imageDataUrl? }`.
Shape kinds: text, rect, ellipse, line, image, triangle, diamond, arrow,
star, table, chart. Coordinates are inches, origin top-left — the PPTX unit.
Every field added after slice 1 carries a zod default/prefault, so decks
saved by older builds parse unchanged (smoke-tested).

Layouts/themes/sizes (`plugins/slide/functions/slide-layouts.ts`): 8 layouts (title, <!-- req:slide-app-0006 -->
title-content, two-content, section, title-only, blank, comparison,
picture-caption), 6 built-in themes, 6 slide-size presets.
`createSlideFromLayout` themes + scales placeholders;
`applyLayoutToSlide` carries title/body text into new placeholders and keeps
free shapes; `applyThemeToDeck` restyles backgrounds, placeholders and
section bands deck-wide. Pure deck operations (duplicate, arrange, align,
find/replace, table/chart factories, visible-slide list) live in
`plugins/slide/functions/slide-operations.ts`.

Server (`packages/server/src/presentations.ts`, tRPC `presentations.*`, therefore <!-- req:slide-app-0007 -->
MCP tools `dockflow_presentations_*` automatically):
list/get/create/update/delete (per-account Postgres `presentations`,
deck JSON, optimistic-concurrency `baseUpdatedAt`), `exportPptx`
(PptxGenJS + transition/animation/hidden/alt-text XML injection in
`packages/server/src/slide-pptx.ts`, returns base64), `importPptx` (JSZip +
PresentationML parse: slides in presentation order, shapes with
geometry/fill/line/font/underline/strike/hyperlink/alt-text, pictures,
tables, charts, speaker notes, hidden slides, transitions and entrance
animations; returns deck, optionally saved).

Client (`plugins/slide/components/SlidePanel.tsx`, panel id `slide`, orchestration only; <!-- req:slide-app-0008 -->
split sections in `plugins/slide/components/slide/`: `SlideCanvas` (incl. Draw Table
overlay), `SlideThumbnail`, `SlideShapeView` (every shape kind incl.
table/chart), `SlideInspector` hosting the File/Insert/Font/Paragraph/
Drawing/Editing sections, `SlideClipboardPane`, `SlidePanelBanners`, and
hooks `use-slide-contributions` / `use-slide-keybindings` /
`use-slide-clipboard`): slide-list sidebar
(drag reorder, transition star, hidden dimming), canvas editor (drag move,
corner resize, double-click text edit, zoom, gridlines + snap), slide
sorter view, inspector (layout, background, transition, theme, size,
footer/date/number, shape format, arrange/align, animation, table/chart
data, find & replace), tools via global toolbar + focused-target actions +
omnibar, undo/redo history, keyboard (Cmd+S/M/D/Z/Y, Cmd+B/I/U, arrows
nudge, Delete, F5/Shift+F5). Persistence localStorage + Postgres per
account; dirty state; import/export .pptx via file picker/download.
Present mode: hidden slides skipped, per-slide transitions, click-stepped
entrance animations, auto-advance timings, black/white screen (B/W),
Home/End/PageUp/PageDown navigation.

Slice 1 parity scope: blank deck, add/duplicate/delete/reorder slides, <!-- req:slide-app-0009 -->
text/shape/image insertion, move/resize, formatting basics, notes,
background, present mode, pptx import/export round-trip.

Slice 2 parity scope: layouts + themes + slide sizes, transitions <!-- req:slide-app-0010 -->
(fade/push/wipe/zoom/dissolve/split, duration, advance on click/after,
apply to all, thumbnail star, pptx round-trip), entrance animations
(appear/fade/fly-in/zoom/wipe, on-click/with/after, duration/delay, pptx
timing round-trip), hidden slides/shapes, tables (header/banded, cell
editing, pptx round-trip), charts (bar/line/pie, data editing, pptx
round-trip), more shapes (triangle/diamond/arrow/star/line), rich text
(font family, underline, strike, line height, vertical align, justify),
shape format (opacity, outline width/dash, flip, lock, exact
position/size/rotation), arrange + align to slide, hyperlink + alt text,
footer/date/slide-number, find & replace, undo/redo, sorter view, zoom,
gridlines/snap, notes/hyperlink/chart/table/transition/animation pptx
round-trip verified by `.dev/scripts/slide-smoke.ts`. Everything else stays
unchecked in the parity list.

Slice 3 parity scope: built-in template gallery (6 templates, Business/ <!-- req:slide-app-0011 -->
Education/Creative categories, search; `plugins/slide/functions/slide-templates.ts`,
server `presentations.templates`/`createFromTemplate`, File menu submenu),
Save a Copy (`presentations.duplicate` by id or current deck), delete
slide(s) and reset slide to layout defaults (placeholder text preserved),
deck statistics (`presentations.statistics`: slides/hidden/shapes/words/
notes/tables/charts/images). All auto-MCP; verified by slide-smoke.

Slice 4 parity scope (§1 File / Backstage depth): document properties <!-- req:slide-app-0012 -->
(author, subject, keywords, comments, category, status, company) on the
deck model with zod defaults, round-tripped through PPTX core properties
(export via PptxGenJS fields, import from docProps/core.xml + app.xml);
Info readout (slide/hidden/shape/word counts, deck JSON size, created/
modified from the saved row); Recent presentations list enriched server-side
(pinned first, slide count, final flag, size) with pin/unpin, remove
(delete), clear-unpinned; Rename (name + deck title together); Save As
(name + format: save a copy in Dockflow, or download .pptx / PDF — PDF
rendered server-side with pdf-lib, one page per visible slide);
Mark as final (deck.final; server rejects content updates while final
except unmarking, panel shows read-only banner and blocks edits);
Document Inspector (server report: comments/notes, hidden slides/shapes,
off-slide content, hyperlinks, alt-text gaps, embedded images, properties
present — with a remove-all for notes/hidden/off-slide findings);
AutoRecover (client snapshot to localStorage every 30s while dirty,
recovery offer on open when snapshot is newer than the saved row,
restore/discard; pure decision logic in plugins/slide/functions/slide-file.ts).
All new procedures auto-MCP. No new dependencies, no DB schema change
(properties/final/pin live in deck JSON). Panel surface:
plugins/slide/components/slide/SlideFileSection.tsx in the inspector sidebar.

Slice 11 parity scope (§4 Draw): ink shapes on the deck model <!-- req:slide-app-0013 -->
(kind 'ink', points in inches with pressure/tilt/time, tool
pen/highlighter/pencil, width, colour, opacity, dash); pure engine
plugins/slide/functions/slide-ink.ts (RDP simplify, bounds, hit-test, stroke/point
erase with splitting, lasso select, move/resize, Ink to Shape
recognition line/rect/ellipse/triangle, convert to freeform shape,
replay timeline, pen presets/custom sets, ruler angle snap + readout);
canvas draw overlay in SlidePanel (pointer capture, pressure, live
stroke), Draw section in the inspector (tools, erasers, lasso, replay
play/pause/speed, touch spacing toggle, draw-with toggle); PPTX
round-trip as custGeom freeform (export points, import custGeom back
to ink). Ink to Text/Math handwriting recognition stays open (no OCR
dependency decision yet). No new dependencies.
