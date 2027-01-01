/**
 * Pure motion-preference resolver (contract .agents/requirements/ux-phase5.md):
 * `appearance.motion` (system | full | reduced | off) plus the OS
 * `prefers-reduced-motion` query resolve to full | reduced | off.
 * `full` overrides the OS, `reduced`/`off` always still motion, and
 * `system` (or any unknown value) follows the OS. CSS motion keys off
 * the `html[data-motion]` stamp with the same semantics in index.css;
 * JS-driven motion reads this resolver, so the two never disagree.
 */

export type MotionPreference = 'full' | 'reduced' | 'off';

export function resolveMotionPreference(
  setting: unknown,
  osReducedMotion: boolean,
): MotionPreference {
  if (setting === 'full') return 'full';
  if (setting === 'reduced') return 'reduced';
  if (setting === 'off') return 'off';
  return osReducedMotion ? 'reduced' : 'full';
}
