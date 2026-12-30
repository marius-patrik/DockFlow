import type { BoardVisibility } from './board-navigation';

export function normalizeBoardVisibility(raw: unknown): BoardVisibility {
  const obj = (raw ?? {}) as Partial<Record<keyof BoardVisibility, unknown>>;
  return {
    ratsnest: obj.ratsnest !== false,
    zoneFill: obj.zoneFill !== false,
    footprintText: obj.footprintText !== false,
  };
}
