import { computedThemeVar } from '@/lib/computed-theme-var';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { findMinimizeTarget } from './find-minimize-target';
import { minimizeKeyframes } from './minimize-keyframes';
import { parseMotionDurationMs } from './parse-motion-duration-ms';
import type { WindowMinimizeEffect } from './resolve-window-minimize-effect';

export interface AnimateWindowMinimizeOptions {
  element: HTMLElement;
  panelId: string;
  effect: WindowMinimizeEffect;
  /** Animate into the pinned-surface button when one exists. */
  intoIcon: boolean;
  direction: 'minimize' | 'restore';
  /** Resolved motion preference; false makes the change instant. */
  motionAllowed: boolean;
  /** Always called exactly once, animation or not. */
  onDone: () => void;
}

/**
 * Play the minimize/restore effect on a floating window element
 * (contract .agents/notes/requirements/styling-minimize-effect.md). Duration, final
 * scale, genie skew and easing come from Motion theme vars. Returns
 * the running animation so a reverse action can cancel it; the
 * completion callback fires on finish, cancel and error alike, so
 * window state can never strand mid-animation.
 */
export function animateWindowMinimize(options: AnimateWindowMinimizeOptions): Animation | null {
  const { element, onDone } = options;
  const duration = parseMotionDurationMs(computedThemeVar('--motion-duration-minimize'), 320);
  if (
    options.effect === 'none' ||
    !options.motionAllowed ||
    duration <= 0 ||
    typeof element.animate !== 'function'
  ) {
    onDone();
    return null;
  }
  const rect = element.getBoundingClientRect();
  const keyframes = minimizeKeyframes({
    effect: options.effect,
    direction: options.direction,
    source: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
    target: options.intoIcon ? findMinimizeTarget(options.panelId) : null,
    finalScale: parseThemeVarNumber(computedThemeVar('--window-minimize-scale'), 0.08, 0.01, 0.9),
    genieSkewDeg: parseThemeVarNumber(computedThemeVar('--window-minimize-genie-skew'), 12, 0, 30),
  });
  const easing = computedThemeVar('--motion-ease-emphasized') || 'cubic-bezier(0.2, 0, 0, 1)';
  const previousPointerEvents = element.style.pointerEvents;
  const previousWillChange = element.style.willChange;
  element.style.pointerEvents = 'none';
  element.style.willChange = 'transform, opacity';
  element.dataset.windowMinimize = options.direction;
  let settled = false;
  let animation: Animation | null = null;
  const settle = () => {
    if (settled) return;
    settled = true;
    // Clear the forwards fill so no transform lingers after restore.
    animation?.cancel();
    element.style.pointerEvents = previousPointerEvents;
    element.style.willChange = previousWillChange;
    delete element.dataset.windowMinimize;
    onDone();
  };
  try {
    animation = element.animate(keyframes, { duration, easing, fill: 'forwards' });
    animation.finished.then(settle, settle);
    return animation;
  } catch {
    settle();
    return null;
  }
}
