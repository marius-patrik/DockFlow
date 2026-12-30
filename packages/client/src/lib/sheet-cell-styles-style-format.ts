import type { SheetFormatPatch } from '@dockflow/plugin-sheet/functions/sheet-format';
import { type SheetCellStyle } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Effective format: a non-empty `format` wins, else the slice-12 `patch`. */
export function styleFormat(style: SheetCellStyle): SheetFormatPatch {
  if (style.format && Object.keys(style.format).length) {
    return structuredClone(style.format) as SheetFormatPatch;
  }
  return structuredClone(style.patch ?? style.format ?? {}) as SheetFormatPatch;
}
