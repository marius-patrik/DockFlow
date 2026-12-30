import type { OpenWithOptions } from './video-open';

export function normalizeOpenWithOptions(input: Partial<OpenWithOptions>): OpenWithOptions {
  const startSec =
    input.startSec !== null && input.startSec !== undefined && input.startSec > 0
      ? input.startSec
      : null;
  let endSec =
    input.endSec !== null && input.endSec !== undefined && input.endSec > 0 ? input.endSec : null;
  if (endSec !== null && startSec !== null && endSec <= startSec) endSec = null;
  const rate = Math.min(4, Math.max(0.25, input.rate ?? 1));
  return {
    startSec,
    endSec,
    rate: Number.isFinite(rate) ? rate : 1,
    subtitlePath: input.subtitlePath?.trim() ? input.subtitlePath.trim() : null,
    playAndPause: input.playAndPause ?? false,
  };
}
