import type { ExportFormatRow, SliceDef } from '../model';

export interface ExportSize {
  width: number;
  height: number;
  scale: number;
}

export interface PlannedExport {
  targetName: string;
  kind: 'artboard' | 'asset' | 'slice';
  x: number;
  y: number;
  width: number;
  height: number;
  row: ExportFormatRow;
  size: ExportSize;
  filename: string;
  nodeIds?: string[];
}

export type PaletteMethod = 'perceptual' | 'selective' | 'adaptive' | 'web';

export interface SvgWebOptions {
  decimals: number;
  minify: boolean;
  responsive: boolean;
  cssMode: 'presentation-attributes' | 'style-attributes' | 'style-element';
  /** Embed fonts as @font-face data (server supplies the CSS) vs outline note. */
  fontMode: 'embed' | 'outline' | 'system';
  fontCss?: string;
  /** Embed linked images (already data URLs in export) vs link. */
  embedImages: boolean;
}

export type ColourVisionType = 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';

export const VISION_MATRICES: Record<
  ColourVisionType,
  [number, number, number, number, number, number, number, number, number]
> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};

export interface AccessibilityNode {
  id: string;
  role: string;
  label: string;
  decorative: boolean;
  hyperlink?: string | undefined;
  depth: number;
}

export interface SliceDragOptions {
  /** Snap edges to whole pixels (web slices export on pixel bounds). */
  snapToPixel?: boolean | undefined;
  /** Shift-drag: constrain to a square from the start corner. */
  square?: boolean | undefined;
  /** Alt-drag: grow from the centre. */
  fromCentre?: boolean | undefined;
  name?: string | undefined;
  type?: SliceDef['type'] | undefined;
}
