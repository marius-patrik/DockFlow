/** Curated monospace stacks for the font picker (UX checklist §5).
 *  Every stack ends in a generic family, so a missing named font falls
 *  back cleanly instead of swapping layout. Labels are font names and
 *  stay untranslated in every locale. */
export interface MonoFontOption {
  label: string;
  stack: string;
}

export const MONO_FONT_OPTIONS: readonly MonoFontOption[] = [
  { label: 'SF Mono', stack: "'SF Mono', ui-monospace, Menlo, monospace" },
  { label: 'Cascadia Code', stack: "'Cascadia Code', 'Cascadia Mono', Consolas, monospace" },
  { label: 'JetBrains Mono', stack: "'JetBrains Mono', ui-monospace, monospace" },
  { label: 'Fira Code', stack: "'Fira Code', ui-monospace, monospace" },
  { label: 'IBM Plex Mono', stack: "'IBM Plex Mono', ui-monospace, monospace" },
  { label: 'Menlo', stack: 'Menlo, ui-monospace, monospace' },
  { label: 'Consolas', stack: 'Consolas, ui-monospace, monospace' },
  { label: 'DejaVu Sans Mono', stack: "'DejaVu Sans Mono', ui-monospace, monospace" },
];
