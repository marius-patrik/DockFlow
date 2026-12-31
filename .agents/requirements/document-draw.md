# Document requirements — Draw (Word parity §4) <!-- req:document-draw-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-draw-0002 -->
parity state and open clauses live in [document.md](document.md)
(§4 Draw). No profile special cases.

## Model (`packages/client/src/lib/document/draw.ts`, pure engine) <!-- req:document-draw-0003 -->

- `InkPoint { x, y, pressure, t }` — coordinates in mm from the canvas <!-- req:document-draw-0004 -->
  top-left; pressure 0..1 (mouse/touch default 0.5, stylus real);
  `t` ms from stroke start (replay).
- `InkStroke { id, pen, colour, widthMm, opacity, effect, points }`; <!-- req:document-draw-0005 -->
  pen kinds `ballpoint | pencil | highlighter | brush | markup`.
  Pencil renders textured (dash + lower opacity), highlighter/markup
  multiply-blend, brush width follows pressure strongly, ballpoint
  lightly. Effects: `none | glow | shadow | soft`.
- `DocumentDrawing { widthCm, heightCm, strokes, wrap, align, <!-- req:document-draw-0006 -->
  rotation, background, altText, annotation }` — floating-object
  properties as data (wrap `inline|square|tight|behind|front`, align
  left/centre/right, rotation degrees). `annotation: true` = ink over
  text (transparent background, markup/highlighter pens).
- `PenDefinition { id, name, pen, colour, widthMm, opacity }` + a <!-- req:document-draw-0007 -->
  custom pen set (add/remove, built-in set as data); persisted by the
  bar in localStorage.
- Junk-repair normalisation everywhere; caps: 500 strokes, 2000 <!-- req:document-draw-0008 -->
  points/stroke, canvas 1..40 cm.

## Engine operations <!-- req:document-draw-0009 -->

- Erasers: stroke (any point within radius removes the stroke), point <!-- req:document-draw-0010 -->
  (points in radius removed, stroke splits), segment (segments
  crossing radius removed, stroke splits).
- Lasso: strokes with any point inside the lasso polygon. <!-- req:document-draw-0011 -->
- Format ink: colour/width/opacity/effect applied to selected (or all). <!-- req:document-draw-0012 -->
- Ink to Shape: classify selected strokes (line, rectangle, oval, <!-- req:document-draw-0013 -->
  triangle, diamond, arrow) from closure/corners (Ramer–Douglas–
  Peucker) and replace with the idealised outline, pen preserved.
- Ink to Math / Ink to Text: $1-style point-cloud template matching. <!-- req:document-draw-0014 -->
  Math symbols `+ − = × ÷ √ π ∞ α β ∑ ∫ ( ) < > / x` + digits;
  text = printed capitals + digits, segmented by x-gaps. Recognition
  runs server-side (`document.draw.recognize`); the engine is shared.
  Honest scope: printed characters, not cursive handwriting.
- Replay: `replayStrokes(drawing, atMs)` returns the partial drawing <!-- req:document-draw-0015 -->
  at a timestamp; the bar animates it.
- Ruler: angle state; strokes snap-project onto the ruler line. <!-- req:document-draw-0016 -->
- InkML: `drawingToInkMl` / `parseInkMl` round-trip (docx inkML <!-- req:document-draw-0017 -->
  interchange); Typst marker `// dockflow-drawing: {json}` + box
  fallback, parser restores.

## Surfaces <!-- req:document-draw-0018 -->

- Tiptap atom node `documentDrawing` (shape-node pattern), SVG node <!-- req:document-draw-0019 -->
  view at real cm size, rotation/align/wrap as box style.
- Transient `DocumentDrawBar` from Insert > Drawing canvas (Draw tab <!-- req:document-draw-0020 -->
  equivalent): pointer canvas (mouse/touch/stylus + pressure), pen
  set + custom pens, colour/thickness, erasers, lasso, select/ink
  mode toggle, ruler angle + snap, replay, format selected, Ink to
  Shape/Math/Text, shapes gallery (reuses §3 catalogue), annotation
  mode, insert/update drawing. Editing a selected drawing loads it.
- Server `document.draw.*` (protected, zod-bounded, auto-MCP): <!-- req:document-draw-0021 -->
  `catalogue`, `drawing` (normalise + SVG + InkML), `recognize`
  (text/math), `inkMl` (import). Server processing per house rule.
- EN/CS/SK `document.draw*` strings, i18n parity gated. <!-- req:document-draw-0022 -->
