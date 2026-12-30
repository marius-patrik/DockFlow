import type { DocumentPageBorder } from '@dockflow/lib/document-types';

/** Border frame descriptor for the editor overlay. */
export function pageBorderCss(border: DocumentPageBorder): {
  border: string;
  outline: string;
  insetPt: number;
} | null {
  if (border.style === 'none') return null;
  if (border.style === 'art') {
    const glyphs: Record<string, string> = {
      stars: '★',
      diamonds: '◆',
      leaves: '❦',
      hearts: '♥',
      waves: '∿',
      checks: '✓',
    };
    void glyphs;
    return {
      border: `${Math.max(2, border.widthPt * 2)}pt dotted ${border.colour}`,
      outline: `1pt solid ${border.colour}`,
      insetPt: border.offsetPt,
    };
  }
  return {
    border: `${border.widthPt}pt ${border.style} ${border.colour}`,
    outline: 'none',
    insetPt: border.offsetPt,
  };
}
