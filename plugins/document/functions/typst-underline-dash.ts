import type { UnderlineStyle } from './character-format';

/** Typst dash pattern for an underline style (null = solid). Wavy has
 * no Typst equivalent: densely-dotted approximates it and the
 * serializer adds a round-trip marker comment. */
export function typstUnderlineDash(style: UnderlineStyle): string | null {
  switch (style) {
    case 'dotted':
      return 'dotted';
    case 'dashed':
      return 'dashed';
    case 'wavy':
      return 'densely-dotted';
    default:
      return null;
  }
}
