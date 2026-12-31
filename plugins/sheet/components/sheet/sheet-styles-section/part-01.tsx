import type { SheetFormatPatch } from '@dockflow/plugin-sheet/functions/sheet-format';
import type { SheetCellStyle, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { TableStyleOptions } from '@dockflow/plugin-sheet/functions/sheet-styles';

export const inputCls = 'w-full rounded-md border bg-transparent px-2 py-1 text-xs';

export const headCls = 'px-1 pt-3 text-xs font-medium text-muted-foreground';

export const btnCls =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export const DENSITY_KEY = 'dockflow-sheet-styles-density';

export const CATEGORIES = [
  'goodBadNeutral',
  'dataModel',
  'titlesHeadings',
  'themed',
  'numberFormat',
  'custom',
] as const;

export type CatalogueStyle = SheetCellStyle & { assigned: number };

/**
 * Richer cell-style operations (slice 15). Optional: when supplied they
 * take precedence over the equivalent slice-12 props below, and they
 * unlock the format-patch editor save, duplicate-with-rename and
 * merge conflict policies that the slice-12 props cannot express.
 */
export interface SheetStylesActions {
  applyStyle: (
    workbook: SheetWorkbook,
    range: string,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  upsert: (
    workbook: SheetWorkbook,
    name: string,
    format: SheetFormatPatch,
    protection: { locked?: boolean; hidden?: boolean },
  ) => Promise<{ workbook: SheetWorkbook }>;
  duplicate: (
    workbook: SheetWorkbook,
    sourceName: string,
    name?: string,
  ) => Promise<{ workbook: SheetWorkbook; name: string }>;
  remove: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  fromSelection: (
    workbook: SheetWorkbook,
    range: string,
    name: string,
    protection: { locked?: boolean; hidden?: boolean },
  ) => Promise<{ workbook: SheetWorkbook }>;
  merge: (
    workbook: SheetWorkbook,
    sourceWorkbook: SheetWorkbook,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{
    workbook: SheetWorkbook;
    added: string[];
    skipped: string[];
    overwritten: string[];
    renamed: { from: string; to: string }[];
  }>;
}

export interface Props {
  snapshot: () => SheetWorkbook | null;
  /** Quiet snapshot for catalogue reads (no toast). */
  peek: () => SheetWorkbook | null;
  apply: (workbook: SheetWorkbook) => void;
  applyCellStyle: (
    workbook: SheetWorkbook,
    range: string,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  upsertCellStyle: (
    workbook: SheetWorkbook,
    name: string,
    fromRange: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  duplicateCellStyle: (
    workbook: SheetWorkbook,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  deleteCellStyle: (
    workbook: SheetWorkbook,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  mergeCellStyles: (
    workbook: SheetWorkbook,
    source: SheetWorkbook,
    overwrite: boolean,
  ) => Promise<{ workbook: SheetWorkbook; added: string[]; skipped: string[] }>;
  applyTableStyle: (
    workbook: SheetWorkbook,
    range: string,
    styleId: string,
    options: TableStyleOptions,
  ) => Promise<{ workbook: SheetWorkbook }>;
  upsertTableStyle: (
    workbook: SheetWorkbook,
    style: { name: string; headerFill: string; headerColor: string; bandFill: string },
  ) => Promise<{ workbook: SheetWorkbook }>;
  deleteTableStyle: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  /** Slice-15 operations; see SheetStylesActions. */
  actions?: SheetStylesActions;
  /**
   * Named-style gallery operations (.agents/requirements/sheet-cell-styles.md):
   * when `catalogue` is supplied the categorised gallery with density
   * toggle renders below, driven by these server commands.
   */
  catalogue?: (workbook: SheetWorkbook | null) => Promise<{ styles: CatalogueStyle[] }>;
  applyStyle?: (
    workbook: SheetWorkbook,
    range: string,
    styleName: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  upsert?: (
    workbook: SheetWorkbook,
    options: {
      name: string;
      format?: SheetCellStyle['format'];
      sourceName?: string;
    },
  ) => Promise<{ workbook: SheetWorkbook }>;
  deleteStyle?: (workbook: SheetWorkbook, name: string) => Promise<{ workbook: SheetWorkbook }>;
  fromSelection?: (
    workbook: SheetWorkbook,
    range: string,
    name: string,
  ) => Promise<{ workbook: SheetWorkbook }>;
  mergeSources?: { id: number; name: string }[];
  mergeFrom?: (
    workbook: SheetWorkbook,
    sourceId: number,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{ workbook: SheetWorkbook; outcomes: { name: string; action: string }[] }>;
  /** Modify the selected style's colours/bold (named-style engine). */
  modifyCellStyle?: (
    workbook: SheetWorkbook,
    styleName: string,
    patch: { fontColor: string; fillColor: string; bold: boolean },
  ) => Promise<{ workbook: SheetWorkbook }>;
  mergeFromWorkbook?: (
    workbook: SheetWorkbook,
    sourceId: number,
    onConflict: 'skip' | 'overwrite' | 'rename',
  ) => Promise<{ workbook: SheetWorkbook; outcomes: { name: string; action: string }[] }>;
  /** Saved workbooks offered as merge sources (slice 15). */
  savedWorkbooks?: { id: number; name: string }[];
  loadSaved?: (id: number) => Promise<SheetWorkbook>;
}

export interface TableStyleControlsProps {
  range: string;
  customTableStyles: { name: string }[];
  run: <T extends { workbook: SheetWorkbook }>(
    action: (wb: SheetWorkbook) => Promise<T>,
    after?: (result: T) => void,
  ) => void;
  applyTableStyle: Props['applyTableStyle'];
  upsertTableStyle: Props['upsertTableStyle'];
  deleteTableStyle: Props['deleteTableStyle'];
}
