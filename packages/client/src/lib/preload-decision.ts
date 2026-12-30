/**
 * Preload the next track only inside the tail window, and never on
 * save-data or slow links. A healthy buffer already covering the
 * remainder needs no preload.
 */
export function preloadDecision(input: {
  remainingSec: number;
  bufferedSec?: number;
  saveData?: boolean;
  effectiveType?: string;
}): { preload: boolean; reason: string } {
  if (input.saveData) return { preload: false, reason: 'save-data' };
  if (input.effectiveType === 'slow-2g' || input.effectiveType === '2g') {
    return { preload: false, reason: 'slow-link' };
  }
  if (!Number.isFinite(input.remainingSec) || input.remainingSec > 30) {
    return { preload: false, reason: 'too-early' };
  }
  if ((input.bufferedSec ?? 0) >= input.remainingSec && input.remainingSec > 0) {
    return { preload: false, reason: 'already-buffered' };
  }
  return { preload: true, reason: 'tail-window' };
}
