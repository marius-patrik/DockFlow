import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';
import { BORDER_STYLE_CODE, type BorderEdge, type SheetFormatPatch } from '@dockflow/plugin-sheet/functions/sheet-format';
import { normalizeColor } from './sheet-format-normalize-color';

export function applyBorder(
  style: Record<string, unknown>,
  border: NonNullable<SheetFormatPatch['border']>,
  row: number,
  column: number,
  range: SheetRange,
) {
  const code = BORDER_STYLE_CODE[border.style ?? 'thin'];
  const edge = { s: code, cl: { rgb: normalizeColor(border.color ?? '#000000') } };
  const thick = { s: BORDER_STYLE_CODE.thick, cl: edge.cl };
  const dbl = { s: BORDER_STYLE_CODE.double, cl: edge.cl };
  const current =
    style.bd && typeof style.bd === 'object' ? { ...(style.bd as Record<string, unknown>) } : {};
  const set = (key: BorderEdge, value: unknown) => {
    if (value === null) delete current[key];
    else current[key] = value;
  };
  const isTop = row === range.startRow;
  const isBottom = row === range.endRow;
  const isLeft = column === range.startColumn;
  const isRight = column === range.endColumn;
  switch (border.preset) {
    case 'none':
      for (const key of ['t', 'r', 'b', 'l', 'tl_br', 'bl_tr'] as BorderEdge[]) set(key, null);
      break;
    case 'bottom':
      if (isBottom) set('b', edge);
      break;
    case 'top':
      if (isTop) set('t', edge);
      break;
    case 'left':
      if (isLeft) set('l', edge);
      break;
    case 'right':
      if (isRight) set('r', edge);
      break;
    case 'all':
      set('t', edge);
      set('r', edge);
      set('b', edge);
      set('l', edge);
      break;
    case 'outside':
      if (isTop) set('t', edge);
      if (isBottom) set('b', edge);
      if (isLeft) set('l', edge);
      if (isRight) set('r', edge);
      break;
    case 'thickBox':
      if (isTop) set('t', thick);
      if (isBottom) set('b', thick);
      if (isLeft) set('l', thick);
      if (isRight) set('r', thick);
      break;
    case 'doubleBottom':
      if (isBottom) set('b', dbl);
      break;
    case 'inside':
    case 'insideHorizontal':
      if (!isBottom) set('b', edge);
      if (border.preset === 'inside' && !isRight) set('r', edge);
      break;
    case 'insideVertical':
      if (!isRight) set('r', edge);
      break;
    default:
      break;
  }
  if (border.edges) {
    const map: Record<string, BorderEdge> = {
      top: 't',
      right: 'r',
      bottom: 'b',
      left: 'l',
      diagonalDown: 'tl_br',
      diagonalUp: 'bl_tr',
    };
    for (const [name, on] of Object.entries(border.edges)) {
      const key = map[name];
      if (key) set(key, on ? edge : null);
    }
  }
  if (Object.keys(current).length) style.bd = current;
  else delete style.bd;
}
