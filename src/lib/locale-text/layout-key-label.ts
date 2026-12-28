/**
 * Keyboard-layout-aware shortcut display (UX §19): bindings are
 * physical (`mod+y` means the KeyY position), so on a QWERTZ layout
 * the key cap reads Z. Given a KeyboardLayoutMap-shaped lookup
 * (code -> cap label), relabel single-letter/digit strokes with the
 * cap the user actually sees; modifiers and named keys pass through.
 */
export function layoutKeyLabel(
  binding: string,
  layout: ReadonlyMap<string, string> | null | undefined,
): string {
  if (!layout || layout.size === 0) return binding;
  return binding
    .split(' ')
    .map((stroke) =>
      stroke
        .split('+')
        .map((part) => {
          if (/^[a-z]$/.test(part)) {
            return layout.get(`Key${part.toUpperCase()}`)?.toLowerCase() ?? part;
          }
          if (/^[0-9]$/.test(part)) return layout.get(`Digit${part}`) ?? part;
          return part;
        })
        .join('+'),
    )
    .join(' ');
}
