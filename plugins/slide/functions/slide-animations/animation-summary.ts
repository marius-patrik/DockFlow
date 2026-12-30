import type { SlideAnimationEntry } from '../slide-model';
import { animationEffectInfo } from './animation-effect-info';

export function animationSummary(entry: SlideAnimationEntry): string {
  const info = animationEffectInfo(entry.category, entry.effect);
  const start =
    entry.start === 'on-click'
      ? 'On click'
      : entry.start === 'with-previous'
        ? 'With previous'
        : 'After previous';
  return `${info?.label ?? entry.effect} · ${start} · ${(entry.durationMs / 1000).toFixed(2)}s`;
}
