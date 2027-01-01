/** PDF viewer shortcuts (#1773): the canonical catalogue behind the
 * toolbar shortcut labels, the panel-scoped key handler and the
 * commands inventory. Every label shown in a menu is bound here. */
export const PDF_SHORTCUTS = [
  { id: 'pdf.print', label: 'Print PDF', binding: 'mod+p', action: 'print' },
  {
    id: 'pdf.highlight',
    label: 'Highlight selection',
    binding: 'mod+shift+h',
    action: 'highlight',
  },
  { id: 'pdf.note', label: 'Add sticky note', binding: 'mod+shift+n', action: 'note' },
  { id: 'pdf.zoom-in', label: 'Zoom in', binding: 'mod+=', action: 'zoom-in' },
  { id: 'pdf.zoom-out', label: 'Zoom out', binding: 'mod+-', action: 'zoom-out' },
  { id: 'pdf.rotate', label: 'Rotate', binding: 'mod+shift+r', action: 'rotate' },
  {
    id: 'pdf.presentation',
    label: 'Presentation mode',
    binding: 'mod+shift+p',
    action: 'presentation',
  },
  { id: 'pdf.search', label: 'Search in document', binding: 'mod+f', action: 'search' },
] as const;

export type PdfShortcutAction = (typeof PDF_SHORTCUTS)[number]['action'];

/** Action for a keydown inside the PDF viewer, or null. Shifted
 * bindings win over their unshifted prefix (⇧⌘P presentation, not print). */
export function pdfShortcutAction(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}): PdfShortcutAction | null {
  if (!event.ctrlKey && !event.metaKey) return null;
  const key = event.key.toLowerCase();
  const binding = `mod+${event.shiftKey ? 'shift+' : ''}${key}`;
  return PDF_SHORTCUTS.find((shortcut) => shortcut.binding === binding)?.action ?? null;
}
