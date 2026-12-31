import type { EditableSymbol } from './symbol-editor-types';

/** Resolve a derived symbol against its library; own pins/graphics win. */
export function resolveSymbol(symbol: EditableSymbol, library: EditableSymbol[]): EditableSymbol {
  if (!symbol.extends) return symbol;
  const parent = library.find((candidate) => candidate.libId === symbol.extends);
  if (!parent) return symbol;
  const resolvedParent = resolveSymbol(parent, library);
  return {
    ...resolvedParent,
    ...symbol,
    extends: undefined,
    pins: symbol.pins.length > 0 ? symbol.pins : resolvedParent.pins,
    graphics: symbol.graphics.length > 0 ? symbol.graphics : resolvedParent.graphics,
    unitCount: symbol.unitCount || resolvedParent.unitCount,
  };
}
