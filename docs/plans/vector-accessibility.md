# Vector §24 Accessibility depth (slice 30)

Contract: deepen parity §24 from slice-9 partials (announcement text engine,
accessibility-tree report, object alt text) to a complete keyboard/screen-reader
model. No new dependencies, no profile special cases.

## Engine `src/lib/illustrator/accessibility.ts`
- Keyboard object navigation: Tab order = layers panel order (top layer first,
  paint order reversed within layer), groups entered as one stop then children,
  hidden/locked/template excluded with reasons; next/previous/first/last with
  wrap, artboard filter, jump by initial letter.
- Accessibility tree mirroring layers order: document → artboards → layers →
  nodes with role (img/group/text/link/presentation), accessible name
  (altText → name → kind fallback), decorative = presentation/hidden,
  locked/hidden state, children for groups.
- Announcements EN/CS/SK: selection (with position "3 of 12"), tool, colour,
  transform, artboard, layer, warning/error with severity word (never colour
  alone), comment pin, navigation boundary.
- Alt-text audit: coverage counts, missing alt on image/group/artboard,
  redundant alt ("image of…", filename-like, >150 chars), decorative-with-alt
  conflict, duplicate alt; severity + plain-text message per finding.
- High-contrast / colour-vision guide+selection colour presets with WCAG
  contrast ratio vs light/dark canvas; custom colour validation.
- Keyboard-only path editing: nudge anchor/handle by step (shift = ×10),
  numeric set anchor/handle, cycle anchor points, all pure transforms on
  subpaths returning new subpaths + announcement.
- Comment pins keyboard list model: ordered pins, next/previous unresolved,
  resolve state, announcement text.

## Server (auto-MCP)
`illustrator.accessibilityCatalogue`, `illustrator.accessibilityOp`
(tree/navigate/announce/audit/presets/nudge-anchor/comments).

## Panel
WorkspacePanel Accessibility section: audit readout + findings, Tab-order list
with focus buttons, announcement preview (locale select), contrast presets,
alt-text editor for selection, decorative toggle. EN/CS/SK keys.

## Honest partials
Live DOM accessibility tree binding and tagged-PDF structure remain open
(export tagging §26); engine + panel list is the operable surface.
