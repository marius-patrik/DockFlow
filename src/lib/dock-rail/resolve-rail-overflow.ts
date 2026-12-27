export type RailOverflow = 'scroll' | 'shrink';

/** Rail overflow setting; anything unknown is the stock scroll. */
export function resolveRailOverflow(value: unknown): RailOverflow {
  return value === 'shrink' ? 'shrink' : 'scroll';
}
