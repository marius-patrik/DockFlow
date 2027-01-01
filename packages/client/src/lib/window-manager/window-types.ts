/** Desktop window model: tiled and floating are peers in one system.
 * Contract: .agents/requirements/desktop-tiling.md. */

export interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type WindowMode = 'tiled' | 'floating' | 'edge' | 'minimized';

export type TilingLayoutId =
  | 'columns'
  | 'rows'
  | 'grid'
  | 'main-stack'
  | 'main-bottom'
  | 'center-main'
  | 'bsp'
  | 'monocle'
  | 'spiral';

export const TILING_LAYOUTS: Array<{ id: TilingLayoutId; label: string }> = [
  { id: 'columns', label: 'Columns' },
  { id: 'rows', label: 'Rows' },
  { id: 'grid', label: 'Grid' },
  { id: 'main-stack', label: 'Main + stack' },
  { id: 'main-bottom', label: 'Main + bottom stack' },
  { id: 'center-main', label: 'Centre main' },
  { id: 'bsp', label: 'BSP' },
  { id: 'spiral', label: 'Spiral' },
  { id: 'monocle', label: 'Monocle' },
];

export function isTilingLayoutId(value: unknown): value is TilingLayoutId {
  return TILING_LAYOUTS.some((layout) => layout.id === value);
}

export type Direction = 'left' | 'right' | 'up' | 'down';

export type SnapZone =
  | 'left-half'
  | 'right-half'
  | 'top-half'
  | 'bottom-half'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'full';
