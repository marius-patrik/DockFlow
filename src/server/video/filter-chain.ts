import { deinterlaceFilter, effectFilters, normalizeEffects } from '../../lib/video-display';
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

/**
 * Full video filter graph (slice 11): single-chain effects stay a
 * plain -vf; graph effects (mirror/kaleidoscope/puzzle/gradient/
 * scopes/logo overlay) become a -filter_complex with [vout] output.
 * Exported for smoke.
 */
