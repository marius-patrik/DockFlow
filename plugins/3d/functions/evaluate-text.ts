export interface TextGlyphOutline {
  anchors: Array<{
    point: { x: number; y: number };
    inHandle?: { x: number; y: number } | undefined;
    outHandle?: { x: number; y: number } | undefined;
  }>;
  closed: boolean;
}

export interface ShapedTextGlyph {
  subpaths: TextGlyphOutline[];
  /** Advance in em units. */
  advance: number;
  isSpace?: boolean;
}

export interface ShapedTextLine {
  glyphs: ShapedTextGlyph[];
  /** True for the last line of a paragraph (justify leaves it ragged). */
  paragraphEnd: boolean;
}

export interface PlacedGlyph {
  glyph: ShapedTextGlyph;
  /** Baseline origin in world units (before shear / follow-curve). */
  x: number;
  y: number;
}

export interface TextLayout {
  placed: PlacedGlyph[];
  lines: number;
  width: number;
  height: number;
}

export type Pt = [number, number];

export interface Contour {
  points: Pt[];
  holes: Pt[][];
}

export interface IndexedPoint {
  point: Pt;
  id: number;
}

export interface TextStatistics {
  characters: number;
  lines: number;
  width: number;
  height: number;
  vertices: number;
  faces: number;
  volume: number;
}
export { defaultText } from './default-text';
export { evaluateTextMesh } from './evaluate-text-mesh';
export { layoutText } from './layout-text';
export { textStatistics } from './text-statistics';
export { textToCurve } from './text-to-curve';
export { wrapGlyphParagraph } from './wrap-glyph-paragraph';
