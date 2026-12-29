import type { TransientMotion } from '@/lib/transient-motion';
import { type MotionRect, originTransformOrigin } from './origin-transform-origin';

export interface PanelMotionPlan {
  keyframes: Keyframe[];
  transformOrigin: string;
}

/**
 * Enter/exit keyframes for a panel surface (UX §9): transform/opacity
 * only, pivoting on the activating control when an origin is known.
 * `fade-zoom` scales from `--motion-enter-scale`, `slide` travels
 * `--motion-enter-offset` from the origin's side of the panel, `fade`
 * is opacity alone. Exit is the exact reverse of enter, so closing
 * retraces the opening path back into the tab/dock icon.
 */
export function panelMotionKeyframes(options: {
  style: TransientMotion;
  direction: 'enter' | 'exit';
  origin: MotionRect | null;
  target: MotionRect;
  enterScale: number;
  enterOffsetPx: number;
}): PanelMotionPlan {
  const { style, direction, origin, target, enterScale, enterOffsetPx } = options;
  const transformOrigin = origin ? originTransformOrigin(origin, target) : '50% 50%';
  const slideSign = origin && origin.y + origin.height / 2 > target.y + target.height / 2 ? 1 : -1;
  const from: Keyframe =
    style === 'fade-zoom'
      ? { opacity: 0, transform: `scale(${enterScale})` }
      : style === 'slide'
        ? { opacity: 0, transform: `translateY(${slideSign * enterOffsetPx}px)` }
        : { opacity: 0 };
  const to: Keyframe = style === 'fade' ? { opacity: 1 } : { opacity: 1, transform: 'none' };
  return {
    keyframes: direction === 'enter' ? [from, to] : [to, from],
    transformOrigin,
  };
}
