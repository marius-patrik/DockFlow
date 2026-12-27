/** Common OpenType features offered as toggles in the theme editor. */
export const FONT_FEATURES: { tag: string; label: string }[] = [
  { tag: 'liga', label: 'Ligatures' },
  { tag: 'clig', label: 'Contextual ligatures' },
  { tag: 'kern', label: 'Kerning' },
  { tag: 'calt', label: 'Contextual alternates' },
  { tag: 'tnum', label: 'Tabular numbers' },
  { tag: 'onum', label: 'Old-style numbers' },
  { tag: 'lnum', label: 'Lining numbers' },
  { tag: 'pnum', label: 'Proportional numbers' },
  { tag: 'frac', label: 'Fractions' },
  { tag: 'ordn', label: 'Ordinals' },
  { tag: 'salt', label: 'Stylistic alternates' },
  { tag: 'ss01', label: 'Stylistic set 1' },
  { tag: 'ss02', label: 'Stylistic set 2' },
  { tag: 'zero', label: 'Slashed zero' },
  { tag: 'smcp', label: 'Small caps' },
  { tag: 'case', label: 'Case-sensitive forms' },
];
