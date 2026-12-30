import { CLIP_MAX_SEC, type ClipPlan, type ClipRequest } from './music-creation';
import { finiteOr } from './music-creation-finite-or';
import { round3 } from './music-creation-round3';

/**
 * Normalise a clip request against the track duration: clamps the
 * window inside the track, caps length per kind, and shrinks fades so
 * fade-in + fade-out never exceed the clip.
 */
export function planClip(request: ClipRequest, trackDurationSec: number | null): ClipPlan {
  const duration = trackDurationSec && trackDurationSec > 0 ? trackDurationSec : null;
  let startSec = Math.max(0, finiteOr(request.startSec, 0));
  if (duration !== null) startSec = Math.min(startSec, Math.max(0, duration - 0.1));
  const requestedEnd =
    request.endSec !== null && Number.isFinite(request.endSec) && request.endSec > startSec
      ? request.endSec
      : (duration ?? startSec + CLIP_MAX_SEC[request.kind]);
  let durationSec = requestedEnd - startSec;
  if (duration !== null) durationSec = Math.min(durationSec, duration - startSec);
  const cap = CLIP_MAX_SEC[request.kind];
  const capped = durationSec > cap;
  durationSec = Math.max(0.1, Math.min(durationSec, cap));
  let fadeInSec = Math.min(Math.max(0, finiteOr(request.fadeInSec, 0)), durationSec);
  let fadeOutSec = Math.min(Math.max(0, finiteOr(request.fadeOutSec, 0)), durationSec);
  if (fadeInSec + fadeOutSec > durationSec) {
    const scale = durationSec / (fadeInSec + fadeOutSec);
    fadeInSec *= scale;
    fadeOutSec *= scale;
  }
  return {
    kind: request.kind,
    startSec: round3(startSec),
    durationSec: round3(durationSec),
    fadeInSec: round3(fadeInSec),
    fadeOutSec: round3(fadeOutSec),
    normalise: request.normalise,
    capped,
  };
}
