import type { FrameExtractionMode, FrameExtractionPlan } from './video-snapshot';
import { clamp } from './video-snapshot-clamp';

/**
 * Burst (N frames from a start point, fixed step), interval (every
 * N seconds across a range) and scene (ffmpeg scene detection)
 * extraction plans. Positions are clamped inside the duration and
 * capped so one request cannot render unbounded frames.
 */
export function planFrameExtraction(input: {
  mode: FrameExtractionMode;
  startSec?: number | undefined;
  endSec?: number | null | undefined;
  durationSec?: number | null | undefined;
  count?: number | undefined;
  intervalSec?: number | undefined;
  sceneThreshold?: number | undefined;
}): FrameExtractionPlan {
  const duration =
    input.durationSec && Number.isFinite(input.durationSec) && input.durationSec > 0
      ? input.durationSec
      : null;
  const start = clamp(input.startSec, 0, duration ?? 7 * 24 * 3600, 0);
  // A frame at exactly EOF does not exist; stay one step inside.
  const lastFrame = duration ? Math.max(start, duration - 0.05) : null;
  const end = Math.max(
    start,
    clamp(input.endSec ?? lastFrame ?? start, start, lastFrame ?? 7 * 24 * 3600, start),
  );
  const maxFrames = 120;
  if (input.mode === 'scene') {
    return {
      mode: 'scene',
      positionsSec: [],
      sceneThreshold: clamp(input.sceneThreshold, 0.05, 0.95, 0.4),
      maxFrames,
    };
  }
  if (input.mode === 'interval') {
    const every = clamp(input.intervalSec, 0.5, 3600, 10);
    const positions: number[] = [];
    for (let at = start; at <= end && positions.length < maxFrames; at += every) {
      positions.push(Math.round(at * 1000) / 1000);
    }
    return { mode: 'interval', positionsSec: positions, sceneThreshold: 0.4, maxFrames };
  }
  const count = Math.round(clamp(input.count, 1, 60, 5));
  const step = clamp(input.intervalSec, 0.04, 60, 1);
  const positions = Array.from(
    { length: count },
    (_, index) => Math.round(Math.min(start + index * step, end) * 1000) / 1000,
  ).filter((at, index, all) => index === 0 || at > (all[index - 1] ?? -1));
  return { mode: 'burst', positionsSec: positions, sceneThreshold: 0.4, maxFrames };
}
