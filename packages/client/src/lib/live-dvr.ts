import { clamp } from './video-playback-depth';

/* Live DVR + timeshift -------------------------------------------------- */

export function liveDvr(input: {
  windowStartSec: number;
  liveEdgeSec: number;
  positionSec: number;
  liveThresholdSec?: number | undefined;
}) {
  const start = clamp(input.windowStartSec, 0, Number.MAX_SAFE_INTEGER, 0);
  const edge = Math.max(start, clamp(input.liveEdgeSec, 0, Number.MAX_SAFE_INTEGER, start));
  const position = clamp(input.positionSec, start, edge, edge);
  const behindLiveSec = Math.round((edge - position) * 10) / 10;
  const threshold = clamp(input.liveThresholdSec ?? 10, 0, 600, 10);
  return {
    windowStartSec: start,
    liveEdgeSec: edge,
    windowSec: Math.round((edge - start) * 10) / 10,
    positionSec: position,
    behindLiveSec,
    atLiveEdge: behindLiveSec <= threshold,
    canSeekBack: position > start,
    jumpToLiveSec: edge,
  };
}
