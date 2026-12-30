export interface PrinterMark {
  kind: 'trim' | 'registration' | 'color-bar' | 'page-info';
  /** Line segments in page coordinates (origin top-left of trim box). */
  segments: { x1: number; y1: number; x2: number; y2: number }[];
  circles: { x: number; y: number; r: number }[];
  swatches: { x: number; y: number; size: number; color: string }[];
  text?: { x: number; y: number; value: string } | undefined;
}
