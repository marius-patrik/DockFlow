import type { EditableSymbol } from './symbol-editor-types';

export function sortPins(
  symbol: EditableSymbol,
  by: 'number' | 'name' | 'position',
): EditableSymbol {
  const numeric = (value: string) => {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
  };
  const pins = [...symbol.pins].sort((a, b) =>
    by === 'name'
      ? a.name.localeCompare(b.name)
      : by === 'position'
        ? b.y - a.y || a.x - b.x
        : numeric(a.number) - numeric(b.number) || a.number.localeCompare(b.number),
  );
  return { ...symbol, pins };
}
