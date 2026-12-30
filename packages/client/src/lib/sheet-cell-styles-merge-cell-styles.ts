import {
  MAX_CELL_STYLES,
  type MergeCellStylesConflict,
  type MergeCellStylesOutcome,
  type MergeReport,
} from '@dockflow/plugin-sheet/functions/sheet-cell-styles';
import type { SheetCellStyle, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { findCellStyle } from './find-cell-style';
import { isValidCellStyleName } from './is-valid-cell-style-name';
import { builtInStyle } from './sheet-cell-styles-built-in-style';
import { reapplyToAssigned } from './sheet-cell-styles-reapply-to-assigned';
import { sameName } from './sheet-cell-styles-same-name';
import { storeStyle } from './sheet-cell-styles-store-style';
import { styleFormat } from './sheet-cell-styles-style-format';
import { uniquifiedName } from './sheet-cell-styles-uniquified-name';

/** Source definitions plus built-ins its assignments reference. */
function incomingStyles(source: SheetWorkbook): SheetCellStyle[] {
  const incoming: SheetCellStyle[] = structuredClone(source.cellStyles);
  const incomingNames = new Set(incoming.map((style) => style.name.toLowerCase()));
  for (const cells of Object.values(source.cellStyleAssignments)) {
    for (const assigned of Object.values(cells)) {
      if (incomingNames.has(assigned.toLowerCase())) continue;
      const builtIn = builtInStyle(assigned);
      if (builtIn) {
        incoming.push(builtIn);
        incomingNames.add(assigned.toLowerCase());
      }
    }
  }
  return incoming;
}

function recordSkip(report: MergeReport, name: string): void {
  report.outcomes.push({ name, action: 'skipped' });
  report.skipped.push(name);
}

function mergeOneStyle(
  next: SheetWorkbook,
  style: SheetCellStyle,
  onConflict: MergeCellStylesConflict,
  report: MergeReport,
): void {
  if (!isValidCellStyleName(style.name)) {
    recordSkip(report, style.name);
    return;
  }
  const conflict = findCellStyle(next, style.name);
  if (conflict && onConflict === 'skip') {
    recordSkip(report, style.name);
    return;
  }
  if (conflict && onConflict === 'overwrite') {
    let stored = next.cellStyles.find((s) => sameName(s.name, style.name));
    if (!stored) {
      if (next.cellStyles.length >= MAX_CELL_STYLES) {
        recordSkip(report, style.name);
        return;
      }
      stored = {
        name: conflict.name,
        ...(conflict.builtIn ? { builtIn: true } : {}),
        format: {},
      };
      next.cellStyles.push(stored);
    }
    stored.category = style.category ?? conflict.category;
    stored.format = styleFormat(style);
    if (style.protection) stored.protection = structuredClone(style.protection);
    else delete stored.protection;
    storeStyle(next, stored);
    reapplyToAssigned(next, stored);
    report.outcomes.push({ name: style.name, action: 'overwritten' });
    report.overwritten.push(conflict.name);
    return;
  }
  if (next.cellStyles.length >= MAX_CELL_STYLES) {
    recordSkip(report, style.name);
    return;
  }
  const finalName = conflict ? uniquifiedName(next, style.name) : style.name;
  const copy = storeStyle(next, {
    ...structuredClone(style),
    name: finalName,
    ...(conflict ? { builtIn: undefined } : {}),
    category: style.category ?? 'custom',
    format: styleFormat(style),
  });
  next.cellStyles.push(copy);
  if (conflict) {
    report.outcomes.push({ name: style.name, action: 'renamed', finalName });
    report.renamed.push({ from: style.name, to: finalName });
  } else {
    report.outcomes.push({ name: style.name, action: 'added' });
    report.added.push(style.name);
  }
}

/**
 * Merge another workbook's cell styles into this one. Both option
 * shapes work (`{ source }`, `{ sourceWorkbook }`, plus the slice-12
 * `overwrite` flag as an alias for `onConflict: 'overwrite'`; when
 * both sources are passed `source` wins) and the result carries both
 * reports (`outcomes` and added/skipped/overwritten/renamed), so
 * either caller reads the shape it expects. Incoming styles are the
 * source definitions plus built-ins its assignments reference;
 * invalid names and styles beyond the workbook cap are skipped.
 */
export function mergeCellStyles(
  workbook: SheetWorkbook,
  options: {
    source?: SheetWorkbook | undefined;
    sourceWorkbook?: SheetWorkbook | undefined;
    onConflict?: MergeCellStylesConflict | undefined;
    overwrite?: boolean | undefined;
  },
): {
  workbook: SheetWorkbook;
  outcomes: MergeCellStylesOutcome[];
  added: string[];
  skipped: string[];
  overwritten: string[];
  renamed: { from: string; to: string }[];
} {
  const source = options.source ?? options.sourceWorkbook;
  if (!source) throw new Error('mergeCellStyles needs a source workbook');
  const onConflict = options.onConflict ?? (options.overwrite ? 'overwrite' : 'skip');
  const next = structuredClone(workbook);
  const report: MergeReport = {
    outcomes: [],
    added: [],
    skipped: [],
    overwritten: [],
    renamed: [],
  };
  for (const style of incomingStyles(source)) {
    mergeOneStyle(next, style, onConflict, report);
  }
  return { workbook: next, ...report };
}
