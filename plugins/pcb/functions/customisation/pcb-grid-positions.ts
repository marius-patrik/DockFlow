import type { PcbPreferences } from './pcb-themes';

/** Grid line positions (mm) covering [min,max] at the editor pitch. */
export function pcbGridPositions(
  prefs: PcbPreferences,
  editor: 'symbol' | 'footprint',
  min: number,
  max: number,
): number[] {
  if (!prefs.showGrid) return [];
  const pitch = prefs.gridMm[editor] ?? 0;
  if (!(pitch > 0) || !(max > min)) return [];
  const out: number[] = [];
  for (let v = Math.ceil(min / pitch) * pitch; v <= max && out.length < 400; v += pitch) {
    out.push(Math.round(v * 1e6) / 1e6);
  }
  return out;
}
