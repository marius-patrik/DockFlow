import type { LayerDisplay } from './board-appearance';
import { clamp01 } from './board-appearance-clamp01';
import type { BoardDesignSetup } from './board-setup';
import { normalizeAppearance } from './normalize-appearance';
import { themeColours } from './theme-colours';

/** Solo wins; disabled technical layers hide; high-contrast greys inactive. */
export function resolveLayerDisplay(
  setup: BoardDesignSetup,
  layer: string,
  options: { hidden?: ReadonlySet<string> | string[]; activeLayer?: string } = {},
): LayerDisplay {
  const appearance = normalizeAppearance(setup.appearance);
  const hidden = options.hidden instanceof Set ? options.hidden : new Set(options.hidden ?? []);
  const colour = themeColours(setup)[layer] ?? '#888888';
  if (setup.disabledTechnicalLayers.includes(layer)) return { visible: false, opacity: 0, colour };
  if (appearance.soloLayer) {
    const visible = layer === appearance.soloLayer;
    return { visible, opacity: visible ? clamp01(appearance.opacity[layer] ?? 1) : 0, colour };
  }
  if (hidden.has(layer)) return { visible: false, opacity: 0, colour };
  const base = clamp01(appearance.opacity[layer] ?? 1);
  if (appearance.highContrast && options.activeLayer && layer !== options.activeLayer)
    return { visible: true, opacity: Math.min(base, 0.25), colour: '#6b7280' };
  return { visible: true, opacity: base, colour };
}
