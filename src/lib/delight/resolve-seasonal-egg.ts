/**
 * Seasonal Easter eggs (UX §14): a quiet line on the empty workspace
 * on a handful of calendar days, nothing more. Static text only — no
 * animation, no confetti, no layout shift beyond one muted line — so
 * it never impedes work and is reduced-motion safe by construction.
 * Confetti stays reserved for genuine milestones
 * (panel-states/celebrate-milestone.ts). Windows are local-calendar
 * days; outside them the resolver returns null and the surface is
 * exactly as before.
 */
export type SeasonalEggId =
  'new-year' | 'spring-equinox' | 'midsummer' | 'halloween' | 'winter-solstice';

interface EggWindow {
  id: SeasonalEggId;
  /** Inclusive [month, day] start, local calendar. */
  from: readonly [number, number];
  /** Inclusive [month, day] end, local calendar. */
  to: readonly [number, number];
}

const WINDOWS: readonly EggWindow[] = [
  { id: 'new-year', from: [12, 31], to: [12, 31] },
  { id: 'new-year', from: [1, 1], to: [1, 1] },
  { id: 'spring-equinox', from: [3, 20], to: [3, 20] },
  { id: 'midsummer', from: [6, 21], to: [6, 21] },
  { id: 'halloween', from: [10, 31], to: [10, 31] },
  { id: 'winter-solstice', from: [12, 21], to: [12, 21] },
];

export function resolveSeasonalEgg(date: Date): SeasonalEggId | null {
  if (Number.isNaN(date.getTime())) return null;
  const month = date.getMonth() + 1;
  const day = date.getDate();
  for (const window of WINDOWS) {
    const afterFrom = month > window.from[0] || (month === window.from[0] && day >= window.from[1]);
    const beforeTo = month < window.to[0] || (month === window.to[0] && day <= window.to[1]);
    if (afterFrom && beforeTo) return window.id;
  }
  return null;
}
