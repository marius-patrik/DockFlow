import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { clamp, type OsdPosition, type OsdStyle } from './video-playback-depth';

export function normalizeOsdStyle(input: PartialUndefined<OsdStyle> | null | undefined): OsdStyle {
  const positions: OsdPosition[] = ['top-left', 'top-center', 'bottom-left', 'bottom-center'];
  return {
    enabled: input?.enabled !== false,
    position: positions.includes(input?.position as OsdPosition)
      ? (input?.position as OsdPosition)
      : 'top-left',
    durationMs: Math.round(clamp(input?.durationMs ?? 2000, 500, 10_000, 2000)),
    fontScale: clamp(input?.fontScale ?? 1, 0.5, 3, 1),
    opacity: clamp(input?.opacity ?? 0.9, 0.1, 1, 0.9),
  };
}
