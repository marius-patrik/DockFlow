import { normaliseChain } from './normalise-chain';
import { type ChainCost, EFFECT_BY_ID, type VideoChainEntry } from './video-effects';
import { clamp } from './video-effects-clamp';

/**
 * Relative CPU estimate: video effects scale with pixel rate
 * against 1080p30, audio effects are flat. Units are comparative
 * within Dockflow, not a benchmark claim.
 */
export function chainCost(
  chain: VideoChainEntry[],
  frame: { width?: number; height?: number; fps?: number } = {},
): ChainCost {
  const width = clamp(frame.width, 16, 15360, 1920);
  const height = clamp(frame.height, 16, 8640, 1080);
  const fps = clamp(frame.fps, 1, 240, 30);
  const pixelScale = (width * height * fps) / (1920 * 1080 * 30);
  let units = 0;
  let activeCount = 0;
  for (const entry of normaliseChain(chain)) {
    if (entry.bypassed) continue;
    const effect = EFFECT_BY_ID.get(entry.id)!;
    activeCount += 1;
    units += effect.kind === 'video' ? effect.cpuCost * pixelScale : effect.cpuCost;
  }
  units = Math.round(units * 10) / 10;
  const verdict = units <= 12 ? 'realtime' : units <= 30 ? 'headroom' : 'heavy';
  return {
    units,
    activeCount,
    verdict,
    note:
      verdict === 'realtime'
        ? 'Realtime on typical hardware at this size/rate'
        : verdict === 'headroom'
          ? 'Needs headroom; consider a lower transcode size'
          : 'Heavy chain; expect transcode lag or dropped frames',
  };
}
