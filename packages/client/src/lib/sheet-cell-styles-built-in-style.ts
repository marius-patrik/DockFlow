import { builtinCellStyles } from './builtin-cell-styles';
import { sameName } from './sheet-cell-styles-same-name';
import type { SheetCellStyle } from './sheet-model';

export function builtInStyle(name: string): SheetCellStyle | undefined {
  return builtinCellStyles().find((style) => sameName(style.name, name));
}
