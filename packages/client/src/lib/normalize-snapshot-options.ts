import type { SnapshotOptions } from './video-snapshot';
import { clamp } from './video-snapshot-clamp';

export function normalizeSnapshotOptions(input: unknown): SnapshotOptions {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    format: raw.format === 'png' ? 'png' : 'jpeg',
    includeSubtitles: raw.includeSubtitles === true,
    includeAdjustments: raw.includeAdjustments !== false,
    includeCrop: raw.includeCrop !== false,
    resolution: raw.resolution === 'display' ? 'display' : 'original',
    displayWidth: Math.round(clamp(raw.displayWidth, 16, 7680, 1280)),
    displayHeight: Math.round(clamp(raw.displayHeight, 16, 4320, 720)),
  };
}
