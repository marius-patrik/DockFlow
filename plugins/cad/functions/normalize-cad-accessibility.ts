import type { CadAccessibilityState } from '../cad-types';

function cleanAltRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim())
      out[key.slice(0, 100)] = value.trim().slice(0, 500);
    if (Object.keys(out).length >= 500) break;
  }
  return out;
}

export function normalizeCadAccessibility(
  raw: Partial<CadAccessibilityState> | null | undefined,
): CadAccessibilityState {
  const prefs = (raw?.prefs ?? {}) as Partial<CadAccessibilityState['prefs']>;
  const scale = Number(prefs.textScale);
  return {
    prefs: {
      announce: prefs.announce !== false,
      highContrastViewport: prefs.highContrastViewport === true,
      colourMap:
        prefs.colourMap === 'cividis' || prefs.colourMap === 'monochrome'
          ? prefs.colourMap
          : 'viridis',
      motion: prefs.motion === 'reduced' || prefs.motion === 'full' ? prefs.motion : 'system',
      largeTargets: prefs.largeTargets === true,
      textScale: Number.isFinite(scale) ? Math.min(1.5, Math.max(1, scale)) : 1,
    },
    designAltText:
      typeof raw?.designAltText === 'string' ? raw.designAltText.trim().slice(0, 1000) : '',
    componentAltText: cleanAltRecord(raw?.componentAltText),
    renderAltText: cleanAltRecord(raw?.renderAltText),
  };
}
