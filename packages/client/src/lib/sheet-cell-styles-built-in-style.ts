import type { SheetCellStyle } from '@dockflow/plugin-sheet/functions/sheet-model';
import { builtinCellStyles } from './builtin-cell-styles';
import { sameName } from './sheet-cell-styles-same-name';

export function builtInStyle(name: string): SheetCellStyle | undefined {
  return builtinCellStyles().find((style) => sameName(style.name, name));
}
