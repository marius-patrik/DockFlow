import type { UnderlineStyle } from './character-format';

export function underlineStyleFromTypstDash(dash: string | null): UnderlineStyle {
  if (dash === 'dotted') return 'dotted';
  if (dash === 'dashed') return 'dashed';
  if (dash === 'densely-dotted') return 'wavy';
  return 'single';
}
