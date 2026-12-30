export type Matrix = [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export interface ExportSvgOptions {
  /** Render region (artboard/asset/slice export); default first artboard. */
  viewBox?: { x: number; y: number; width: number; height: number } | undefined;
  /** Only these top-level nodes (asset export). */
  nodeIds?: string[] | undefined;
  /** Background rect colour (slice/matte background). */
  background?: string | undefined;
}
