# Slide slice 5 — Clipboard (§2.1) + thumbnail selection (§2.2)

Status: built (2026-12-27), merge-pending stacked on slice 4. Default paste mode persists in localStorage (settings.json on the slice-4 base carries a merge artefact; move to a settings key when it lands clean). Base: `agent/slide-parity-slice4` (31 checked).

## Scope

PowerPoint Home §2.1 Clipboard and the §2.2 thumbnail-pane boxes:

- Cut / Copy / Paste (Ctrl+X/C/V) for shapes, slides and text.
- Paste Special: keep source formatting, use destination theme,
  picture, unformatted text.
- Paste options after paste + default paste behaviour setting
  (`slide.defaultPasteMode`, persisted per account via settings).
- Format Painter: single use, double-click lock, Esc cancel.
- Clipboard pane: history (24 items), paste all, clear all, preview.
- Copy as picture (SVG picture shape + system clipboard image where the
  browser allows).
- Drag-and-drop move/copy: Ctrl-drag copies a shape; thumbnail drag
  reorders (existing) and multi-select drag moves the selected block.
- Cross-app paste: plain text, HTML (tags stripped to text), image
  files from the system clipboard become shapes.
- Thumbnail pane: Ctrl/Shift multi-select, drag reorder, context menu
  (cut/copy/paste/duplicate/delete/hide).
- Copy/cut/paste slides between presentations: payload carries the
  source theme; Paste Special destination-theme remaps theme colours
  and fonts onto the destination deck.

## Contract

`src/lib/slide-clipboard.ts` (pure, shared client/server):

```ts
type SlideClipboardPayload =
  | { kind: 'shapes'; shapes: SlideShape[]; theme: SlideTheme }
  | { kind: 'slides'; slides: Slide[]; theme: SlideTheme }
  | { kind: 'text'; text: string };
type PasteMode = 'keep-source' | 'destination-theme' | 'picture' | 'unformatted-text';
serializeClipboardPayload(payload): string   // dockflow marker JSON
parseClipboardPayload(text): payload | null  // junk -> null
pastePayload(deck, slideIndex, payload, mode): { deck, slideIndex, selectedShapeId }
captureFormat(shape): SlideFormatPaint
applyFormat(shape, paint): SlideShape
shapeToSvgPicture(shape): SlideShape         // image shape, SVG data URL
clipboardPreview(payload): string            // pane label
pushClipboardHistory(history, payload): payload[]  // dedupe, cap 24
```

- Payloads validate through the slide zod schemas; ids regenerate on
  paste; pasted shapes offset +0.3in (PowerPoint cascade), role cleared.
- Destination-theme paste remaps exact source theme text/accent/
  background colours and heading/body fonts to the destination theme.
- Unformatted text paste inserts a plain text box in destination body
  font/colour; picture paste inserts one SVG picture per shape/slide.
- System clipboard: `navigator.clipboard.writeText` carries the marker
  JSON plus human-readable text fallback is the payload text itself;
  reading uses the `paste` event (no permission prompt) and falls back
  to the in-app history when the system clipboard holds no payload.
- Server: `presentations.paste` (auto-MCP) applies a payload to a deck
  server-side and returns the new deck — same engine, no client-only
  processing. `presentations.clipboardProbe` validates a payload string.

## Verification

Unit tests `tests/unit/slide-clipboard.test.ts`; slide-smoke gains
slice-5 checks; Biome; bun-build panel + server.
