import { deinterlaceFilter } from '@dockflow/client/lib/deinterlace-filter';
import { effectFilters } from '@dockflow/client/lib/effect-filters';
import { normalizeEffects } from '@dockflow/client/lib/normalize-effects';
import type { Rendition, VideoOptions } from './video-types';

export function filterChain(
  options: VideoOptions,
  rendition: Rendition | null,
  extraBefore: string[] = [],
): string {
  const f: string[] = [];
  const deinterlace = deinterlaceFilter(options.deinterlace ?? 'off');
  if (deinterlace) f.push(deinterlace);
  f.push(...extraBefore);
  const a = options.adjustments;
  if (a.brightness !== 0 || a.contrast !== 1 || a.saturation !== 1 || a.gamma !== 1)
    f.push(
      `eq=brightness=${a.brightness}:contrast=${a.contrast}:saturation=${a.saturation}:gamma=${a.gamma}`,
    );
  if (a.hue !== 0) f.push(`hue=h=${a.hue}`);
  f.push(...effectFilters(normalizeEffects(options.effects)));
  if (rendition) f.push(`scale=${rendition.width}:${rendition.height}:flags=lanczos`);
  f.push('format=yuv420p');
  return f.join(',');
}
