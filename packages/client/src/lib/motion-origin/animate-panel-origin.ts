import { computedThemeVar } from '@/lib/computed-theme-var';
import { motionAllowsAnimation } from '@/lib/motion-preference/motion-allows-animation';
import { resolveMotionPreference } from '@/lib/motion-preference/resolve-motion-preference';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { resolveTransientMotion } from '@/lib/resolve-transient-motion';
import { parseMotionDurationMs } from '@/lib/window-minimize/parse-motion-duration-ms';
import type { MotionRect } from './origin-transform-origin';
import { panelMotionKeyframes } from './panel-motion-keyframes';

/**
 * Play the panel enter/exit animation from/to `origin` (UX §9 spatial
 * continuity). Style comes from `appearance.panelMotion` (stamped as
 * html[data-panel-motion]), duration/easing/scale/offset from the
 * Motion theme vars (`--motion-duration-{enter,exit}`,
 * `--motion-ease-{enter,exit}`), and reduced/off motion — setting or
 * OS — makes the change instant. `onDone` fires exactly once on
 * finish, cancel and error alike, so a close can never strand.
 */
export function animatePanelOrigin(options: {
  element: HTMLElement;
  origin: MotionRect | null;
  direction: 'enter' | 'exit';
  onDone?: (() => void) | undefined;
}): Animation | null {
  const { element, direction, onDone } = options;
  const root = document.documentElement;
  const style = resolveTransientMotion(root.dataset.panelMotion, 'fade-zoom');
  const motionAllowed = motionAllowsAnimation(
    resolveMotionPreference(
      root.dataset.motion,
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    ),
  );
  const duration = parseMotionDurationMs(
    computedThemeVar(direction === 'enter' ? '--motion-duration-enter' : '--motion-duration-exit'),
    direction === 'enter' ? 180 : 120,
  );
  const rect = element.getBoundingClientRect();
  if (
    style === 'none' ||
    !motionAllowed ||
    duration <= 0 ||
    rect.width === 0 ||
    rect.height === 0 ||
    typeof element.animate !== 'function'
  ) {
    onDone?.();
    return null;
  }
  const plan = panelMotionKeyframes({
    style,
    direction,
    origin: options.origin,
    target: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
    enterScale: parseThemeVarNumber(computedThemeVar('--motion-enter-scale'), 0.95, 0.5, 1),
    enterOffsetPx: parseThemeVarNumber(computedThemeVar('--motion-enter-offset'), 8, 0, 64),
  });
  const easing =
    computedThemeVar(direction === 'enter' ? '--motion-ease-enter' : '--motion-ease-exit') ||
    'cubic-bezier(0.2, 0, 0, 1)';
  const previousOrigin = element.style.transformOrigin;
  const previousWillChange = element.style.willChange;
  element.style.transformOrigin = plan.transformOrigin;
  element.style.willChange = 'transform, opacity';
  element.dataset.panelMotionState = direction;
  let settled = false;
  let animation: Animation | null = null;
  const settle = () => {
    if (settled) return;
    settled = true;
    animation?.cancel();
    element.style.transformOrigin = previousOrigin;
    element.style.willChange = previousWillChange;
    delete element.dataset.panelMotionState;
    onDone?.();
  };
  try {
    animation = element.animate(plan.keyframes, { duration, easing, fill: 'forwards' });
    animation.finished.then(settle, settle);
    return animation;
  } catch {
    settle();
    return null;
  }
}
