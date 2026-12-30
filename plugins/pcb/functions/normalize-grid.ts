import { GRID_PRESETS } from './board-appearance';
import type { BoardGrid } from './board-setup';
import { defaultGrid } from './default-grid';

export function normalizeGrid(input: Partial<BoardGrid> | undefined): BoardGrid {
  const base = defaultGrid();
  if (!input || typeof input !== 'object') return base;
  const preset = GRID_PRESETS.find((entry) => entry.id === input.presetId);
  const positive = (value: unknown, fallback: number) =>
    typeof value === 'number' && value > 0 && value <= 100 ? value : fallback;
  return {
    presetId: preset ? preset.id : 'custom',
    xMm: positive(input.xMm, preset?.xMm ?? base.xMm),
    yMm: positive(input.yMm, preset?.yMm ?? base.yMm),
    magnetic: {
      pads: input.magnetic?.pads !== false,
      trackEnds: input.magnetic?.trackEnds !== false,
      graphics: input.magnetic?.graphics !== false,
      origin: input.magnetic?.origin !== false,
    },
  };
}
