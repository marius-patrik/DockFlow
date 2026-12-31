import { logoOverlayXY } from './logo-overlay-xy';
import type { LogoPosition } from './video-recording';

/** filter_complex graph compositing, in order: base video filters
 * (already a comma chain, may be empty), bitmap-subtitle overlay,
 * logo overlay. Input 0 is the source; input 1 (when present) is the
 * looped logo image. Output label is [vout]. */
export function buildOverlayFilterComplex(input: {
  baseFilters: string[];
  bitmapSubtitleStream: number | null;
  logo: { position: LogoPosition; opacity: number; scalePct: number } | null;
}): string {
  const parts: string[] = [];
  let current = '0:v';
  if (input.baseFilters.length > 0) {
    parts.push(`[${current}]${input.baseFilters.join(',')}[base]`);
    current = 'base';
  }
  if (input.bitmapSubtitleStream !== null) {
    parts.push(`[${current}][0:${input.bitmapSubtitleStream}]overlay=(W-w)/2:H-h-24[subbed]`);
    current = 'subbed';
  }
  if (input.logo) {
    const opacity = Math.min(1, Math.max(0.05, input.logo.opacity));
    const scale = Math.min(100, Math.max(2, Math.round(input.logo.scalePct)));
    parts.push(
      `[1:v]scale=iw*${scale}/100:-1,format=rgba,colorchannelmixer=aa=${opacity.toFixed(2)}[logo]`,
    );
    const { x, y } = logoOverlayXY(input.logo.position);
    parts.push(`[${current}][logo]overlay=${x}:${y}:shortest=1[withlogo]`);
    current = 'withlogo';
  }
  if (current !== 'vout') parts.push(`[${current}]null[vout]`);
  return parts.join(';');
}
