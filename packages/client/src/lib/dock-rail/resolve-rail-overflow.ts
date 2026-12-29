export type RailOverflow = 'scroll' | 'shrink' | 'menu';

/** Rail overflow setting; anything unknown is the stock scroll. */
export function resolveRailOverflow(value: unknown): RailOverflow {
  return value === 'shrink' || value === 'menu' ? value : 'scroll';
}
