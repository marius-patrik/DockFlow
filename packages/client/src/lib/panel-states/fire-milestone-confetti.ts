import { resolveMotionPreference } from '@/lib/motion-preference/resolve-motion-preference';
import { planConfettiBurst } from './plan-confetti-burst';
import { shouldFireConfetti } from './should-fire-confetti';

/**
 * Milestone confetti burst (UX §14): a brief, pointer-events-none
 * overlay that removes itself — it never impedes work, never takes
 * focus, and is hidden from assistive tech (the milestone toast is
 * the announcement). One burst at a time; reduced/off motion (the
 * `appearance.motion` setting stamped on <html>, or the OS query
 * under `system`) skips the burst entirely. Returns true when fired.
 */
const CONTAINER_ID = 'dockflow-milestone-confetti';

export function fireMilestoneConfetti(milestoneId: string): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const setting = document.documentElement.dataset.motion;
  const osReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!shouldFireConfetti(resolveMotionPreference(setting, osReduced))) return false;
  if (document.getElementById(CONTAINER_ID)) return false;

  const container = document.createElement('div');
  container.id = CONTAINER_ID;
  container.setAttribute('aria-hidden', 'true');
  container.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:60';
  const particles = planConfettiBurst(milestoneId);
  let longestMs = 0;
  for (const particle of particles) {
    const piece = document.createElement('span');
    piece.style.cssText = [
      'position:absolute',
      'top:-16px',
      `left:${particle.leftPercent}%`,
      `width:${particle.sizePx}px`,
      `height:${Math.round(particle.sizePx * 0.6)}px`,
      `background:${particle.color}`,
      'border-radius:2px',
      'opacity:0',
    ].join(';');
    container.append(piece);
    piece.animate(
      [
        { transform: 'translate3d(0,0,0) rotate(0deg)', opacity: 1 },
        {
          transform: `translate3d(${particle.driftPx}px,105vh,0) rotate(${particle.rotationDeg}deg)`,
          opacity: 0.9,
          offset: 0.85,
        },
        {
          transform: `translate3d(${particle.driftPx}px,110vh,0) rotate(${particle.rotationDeg}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: particle.durationMs,
        delay: particle.delayMs,
        easing: 'cubic-bezier(.2,.7,.4,1)',
        fill: 'forwards',
      },
    );
    longestMs = Math.max(longestMs, particle.delayMs + particle.durationMs);
  }
  document.body.append(container);
  window.setTimeout(() => container.remove(), longestMs + 100);
  return true;
}
