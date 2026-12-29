/**
 * Native window edge resize + snap geometry (styling §B).
 * Pure: direction from a point inside the adjustable resize zone,
 * snap of a window rect to monitor edges within the adjustable
 * snap distance. The Tauri component feeds real values in.
 * Form follows function.
 */

export type WindowResizeDirection =
  'North' | 'South' | 'East' | 'West' | 'NorthEast' | 'NorthWest' | 'SouthEast' | 'SouthWest';

export interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function windowResizeDirection(
  point: { x: number; y: number },
  size: { width: number; height: number },
  zone: number,
): WindowResizeDirection | null {
  if (zone <= 0) return null;
  const west = point.x < zone;
  const east = point.x >= size.width - zone;
  const north = point.y < zone;
  const south = point.y >= size.height - zone;
  if (north && west) return 'NorthWest';
  if (north && east) return 'NorthEast';
  if (south && west) return 'SouthWest';
  if (south && east) return 'SouthEast';
  if (north) return 'North';
  if (south) return 'South';
  if (west) return 'West';
  if (east) return 'East';
  return null;
}

/** Snap window edges to monitor edges when within `distance` px. */
