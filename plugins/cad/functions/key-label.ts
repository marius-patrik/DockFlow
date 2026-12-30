/** Layout-independent key label: physical key names, Mod for Cmd/Ctrl. */
export function keyLabel(binding: string): string {
  return binding
    .split('+')
    .map((part) => {
      const key = part.trim().toLowerCase();
      if (key === 'mod' || key === 'cmd' || key === 'ctrl' || key === 'control') return 'Mod';
      if (key === 'alt' || key === 'option') return 'Alt';
      if (key === 'shift') return 'Shift';
      if (key === 'esc' || key === 'escape') return 'Esc';
      if (key === 'enter' || key === 'return') return 'Enter';
      return key.length === 1 ? key.toUpperCase() : key[0]?.toUpperCase() + key.slice(1);
    })
    .join('+');
}
