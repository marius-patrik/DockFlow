import type { FramePolicy } from './video-streaming';

/** Frame drop/duplicate policy under load — audio clock always wins. */
export function frameDropPolicy(input: {
  lateMs: number;
  queueDepth: number;
  audioDriftMs: number;
  variableFrameRate: boolean;
}): FramePolicy {
  const vsync = input.variableFrameRate ? 'vfr' : 'cfr';
  if (input.lateMs > 120 || input.queueDepth > 8) {
    return {
      action: 'drop',
      vsync,
      reason: 'Video is behind the audio clock; dropping frames to resync (audio never drifts)',
    };
  }
  if (input.lateMs < -80) {
    return {
      action: 'duplicate',
      vsync,
      reason: 'Video is ahead of the audio clock; duplicating a frame to hold sync',
    };
  }
  if (Math.abs(input.audioDriftMs) > 40) {
    return {
      action: 'keep',
      vsync,
      reason: 'Audio drift beyond 40 ms: resample-compensate audio, keep video frames',
    };
  }
  return { action: 'keep', vsync, reason: 'Within sync tolerance' };
}
