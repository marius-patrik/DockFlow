import type { LiveShape } from './model';
import { clamp } from './shapes-clamp';

/** Trust-boundary normalisation for live-shape parameters. */
export function normalizeLiveShape(raw: unknown): LiveShape | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const radii = Array.isArray(r.cornerRadii)
    ? (r.cornerRadii.slice(0, 4).map((n) => clamp(Number(n) || 0, 0, 100000)) as [
        number,
        number,
        number,
        number,
      ])
    : undefined;
  while (radii && radii.length < 4) radii.push(radii[radii.length - 1] ?? 0);
  const types = Array.isArray(r.cornerTypes)
    ? (r.cornerTypes
        .slice(0, 4)
        .map((t) =>
          t === 'inverted' || t === 'chamfer' ? t : 'round',
        ) as LiveShape['cornerTypes'])
    : undefined;
  while (types && types.length < 4) types.push('round');
  const live: LiveShape = {
    cornerRadii: radii,
    cornerTypes: types,
    cornerRadiusLinked: r.cornerRadiusLinked === true ? true : undefined,
    pieStart: typeof r.pieStart === 'number' ? ((r.pieStart % 360) + 360) % 360 : undefined,
    pieEnd: typeof r.pieEnd === 'number' ? ((r.pieEnd % 360) + 360) % 360 : undefined,
    starInnerRatio:
      typeof r.starInnerRatio === 'number' ? clamp(r.starInnerRatio, 0.01, 0.99) : undefined,
    rotation: typeof r.rotation === 'number' ? clamp(r.rotation, -3600, 3600) : undefined,
  };
  return Object.values(live).some((v) => v !== undefined) ? live : undefined;
}
