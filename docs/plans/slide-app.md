# Plan + contract: Slide app (PowerPoint parity, slice 1)

Patrik chose custom Slide editor + PptxGenJS export + pptx parser import
(2026-12-27). Checklist: `docs/parity/slide.md` (596 items).

## Contract

Deck model (`src/lib/slide-model.ts`, shared client/server, zod-validated):
`SlideDeck { title, widthIn, heightIn, slides[] }`,
`Slide { id, background, notes, shapes[] }`,
`SlideShape { id, kind: text|rect|ellipse|line|image, x,y,w,h (inches),
rotation, text, fontSize, bold, italic, color, fill, lineColor, align,
imageDataUrl? }`. Coordinates are inches, origin top-left — the PPTX unit.

Server (`src/server/presentations.ts`, tRPC `presentations.*`, therefore
MCP tools `dockflow_presentations_*` automatically):
list/get/create/update/delete (per-account Postgres `presentations`,
deck JSON, optimistic-concurrency `baseUpdatedAt`), `exportPptx`
(PptxGenJS, returns base64), `importPptx` (JSZip + PresentationML parse:
slides in presentation order, shapes with geometry/fill/text runs,
pictures as data URLs; returns deck, optionally saved).

Client (`src/panels/SlidePanel.tsx`, panel id `slide`): slide-list sidebar
(content), canvas editor (drag move, corner resize, double-click text
edit), inspector sidebar for selected shape, tools via global toolbar +
focused-target actions + omnibar (search decks/slides), context actions.
Persistence localStorage + Postgres per account; dirty state; Cmd+S save;
import/export .pptx via file picker/download. Present mode: fullscreen
slide navigation.

Slice 1 parity scope: blank deck, add/duplicate/delete/reorder slides,
text/shape/image insertion, move/resize, formatting basics, notes,
background, present mode, pptx import/export round-trip for the model
above. Everything else stays unchecked in the parity list.
