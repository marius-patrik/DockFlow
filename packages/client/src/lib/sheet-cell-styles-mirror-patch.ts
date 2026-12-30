import type { SheetCellStyle } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Keep `format` and the slice-12 `patch` record in sync (mutates). */
export function mirrorPatch(style: SheetCellStyle): SheetCellStyle {
  if (!style.format || !Object.keys(style.format).length) {
    style.format = structuredClone(style.patch ?? {}) as SheetCellStyle['format'];
  }
  style.patch = structuredClone(style.format) as Record<string, unknown>;
  return style;
}
