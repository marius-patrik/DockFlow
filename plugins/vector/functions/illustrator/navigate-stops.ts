import type { NavStop } from './accessibility';

export function navigateStops(
  stops: NavStop[],
  currentId: string | null,
  direction: 'next' | 'previous' | 'first' | 'last',
): NavStop | null {
  if (stops.length === 0) return null;
  if (direction === 'first') return stops[0] ?? null;
  if (direction === 'last') return stops[stops.length - 1] ?? null;
  const index = stops.findIndex((s) => s.id === currentId);
  if (index === -1)
    return direction === 'next' ? (stops[0] ?? null) : (stops[stops.length - 1] ?? null);
  const next =
    direction === 'next' ? (index + 1) % stops.length : (index - 1 + stops.length) % stops.length;
  return stops[next] ?? null;
}
