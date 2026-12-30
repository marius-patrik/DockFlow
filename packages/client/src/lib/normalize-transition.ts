import {
  type SlideTransition,
  slideTransitionSchema,
} from '@dockflow/plugin-slide/functions/slide-model';
import { TRANSITION_SOUNDS, type TransitionOption } from './slide-transitions';
import { transitionInfo } from './transition-info';

/** Junk-tolerant normalize: unknown kind → none, options pruned to
 * the kind's spec (defaults restored for options it does not take). */
export function normalizeTransition(raw: unknown): SlideTransition {
  const parsed = slideTransitionSchema.safeParse(raw ?? {});
  const base = parsed.success ? parsed.data : slideTransitionSchema.parse({});
  const info = transitionInfo(base.kind);
  const has = (o: TransitionOption) => info.options.includes(o);
  const defaults = slideTransitionSchema.parse({});
  return {
    ...base,
    durationMs: Math.min(60_000, Math.max(0, Math.round(base.durationMs) || 0)),
    advanceAfterMs: Math.min(3_600_000, Math.max(0, Math.round(base.advanceAfterMs) || 0)),
    direction: has('direction') || has('directionDiag') ? base.direction : defaults.direction,
    orientation: has('orientation') ? base.orientation : defaults.orientation,
    inOut: has('inOut') ? base.inOut : defaults.inOut,
    shape: has('shape') ? base.shape : defaults.shape,
    throughBlack: has('throughBlack') ? base.throughBlack : false,
    pattern: has('pattern') ? base.pattern : defaults.pattern,
    spokes: has('spokes') ? base.spokes : defaults.spokes,
    contentScope: has('contentScope') ? base.contentScope : defaults.contentScope,
    sound:
      base.sound === 'custom' && base.soundDataUrl
        ? 'custom'
        : TRANSITION_SOUNDS.some((s) => s.id === base.sound)
          ? base.sound
          : 'none',
    soundDataUrl: base.sound === 'custom' ? base.soundDataUrl : '',
    soundLoop: base.sound !== 'none' ? base.soundLoop : false,
  };
}
