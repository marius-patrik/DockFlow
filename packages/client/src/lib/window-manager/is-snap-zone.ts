import { SNAP_ZONES } from './window-rules';
import type { SnapZone } from './window-types';

export function isSnapZone(value: unknown): value is SnapZone {
  return typeof value === 'string' && (SNAP_ZONES as string[]).includes(value);
}
