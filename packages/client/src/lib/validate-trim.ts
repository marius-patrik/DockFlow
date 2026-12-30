import type { TrimResult } from '@dockflow/plugin-slide/functions/slide-media';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function validateTrim(shape: SlideShape): TrimResult {
  const duration = Math.max(0, shape.mediaDurationSec);
  const start = Math.max(0, shape.mediaTrimStartSec);
  const end = shape.mediaTrimEndSec > 0 ? shape.mediaTrimEndSec : duration;
  const valid = duration === 0 || (start < duration && end > start && end <= duration + 0.001);
  const effective = Math.max(0, (duration ? Math.min(end, duration) : end) - start);
  return {
    trimStartSec: start,
    trimEndSec: shape.mediaTrimEndSec,
    effectiveDurationSec: Math.round(effective * 100) / 100,
    fadeInSec: Math.min(shape.mediaFadeInSec, effective || shape.mediaFadeInSec),
    fadeOutSec: Math.min(shape.mediaFadeOutSec, effective || shape.mediaFadeOutSec),
    valid,
    reason: valid ? 'Trim within media duration.' : 'Trim start/end outside media duration.',
  };
}
