/** Display form of a chord for menus/tooltips per OS preference. */
export function displayChord(chord: string, os: 'auto' | 'mac' | 'windows'): string {
  const mac = os === 'mac';
  return chord
    .split('+')
    .map((part) => {
      if (mac) {
        if (part === 'Cmd') return '⌘';
        if (part === 'Alt') return '⌥';
        if (part === 'Shift') return '⇧';
        if (part === 'Ctrl') return '⌃';
        return part;
      }
      if (part === 'Cmd') return 'Ctrl';
      return part;
    })
    .join(mac ? '' : '+');
}
