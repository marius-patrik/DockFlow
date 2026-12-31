import { childList } from '../child-list';
import type { SList } from '../sexpr';
import { colorValue } from './color-value';

export function strokeColor(node: SList): string | undefined {
  const stroke = childList(node, 'stroke');
  return colorValue(stroke ? childList(stroke, 'color') : undefined);
}
