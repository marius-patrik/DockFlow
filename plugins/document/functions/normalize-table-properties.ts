import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { DEFAULT_PROPERTIES, TABLE_STYLES, type TableProperties } from './tables';
import { clamp } from './tables-clamp';

/** Trust boundary for dialog / procedure input; junk repairs to defaults. */
export function normalizeTableProperties(
  input: PartialUndefined<TableProperties> | null | undefined,
): TableProperties {
  const margins = input?.cellMarginsCm;
  const options = input?.styleOptions;
  const styleId = TABLE_STYLES.some((style) => style.id === input?.styleId)
    ? (input?.styleId as string)
    : DEFAULT_PROPERTIES.styleId;
  return {
    alignment:
      input?.alignment === 'center' || input?.alignment === 'right' ? input.alignment : 'left',
    indentCm: clamp(input?.indentCm, 0, 10, 0),
    textWrapping: input?.textWrapping === 'around' ? 'around' : 'none',
    cellMarginsCm: {
      top: clamp(margins?.top, 0, 5, 0),
      bottom: clamp(margins?.bottom, 0, 5, 0),
      left: clamp(margins?.left, 0, 5, 0.19),
      right: clamp(margins?.right, 0, 5, 0.19),
    },
    cellSpacingCm: clamp(input?.cellSpacingCm, 0, 5, 0),
    altTitle: typeof input?.altTitle === 'string' ? input.altTitle.slice(0, 300) : '',
    altDescription:
      typeof input?.altDescription === 'string' ? input.altDescription.slice(0, 2000) : '',
    direction: input?.direction === 'rtl' ? 'rtl' : 'ltr',
    styleId,
    styleOptions: {
      headerRow: options?.headerRow !== false,
      totalRow: options?.totalRow === true,
      bandedRows: options?.bandedRows !== false,
      bandedColumns: options?.bandedColumns === true,
      firstColumn: options?.firstColumn === true,
      lastColumn: options?.lastColumn === true,
    },
    repeatHeaderRows: input?.repeatHeaderRows === true,
    allowRowBreakAcrossPages: input?.allowRowBreakAcrossPages !== false,
  };
}
