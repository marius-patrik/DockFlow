import type { SheetCustomProperty, SheetWorkbook } from './sheet-model';
import { columnLetters } from './sheet-model';

/**
 * Workbook file checks (.agents/notes/requirements/sheet-workbook-file.md): Inspect
 * Document, Check Accessibility, Check Compatibility, personal-info
 * removal and custom-property validation. Pure functions over the
 * workbook model; the server runs them (sheet.inspect etc.).
 */

export interface SheetFileFinding {
  kind: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  location?: string;
}

const PERSONAL_FIELDS = ['author', 'lastModifiedBy', 'company', 'manager'] as const;

function eachSheet(workbook: SheetWorkbook) {
  return workbook.sheetOrder
    .map((id) => workbook.sheets[id])
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
}

export function inspectWorkbook(workbook: SheetWorkbook): SheetFileFinding[] {
  const findings: SheetFileFinding[] = [];
  for (const field of PERSONAL_FIELDS) {
    const value = workbook.properties[field];
    if (value?.trim())
      findings.push({
        kind: 'personal-info',
        severity: 'warning',
        message: `Personal information present: ${field} = “${value}”`,
        location: 'Workbook properties',
      });
  }
  if (workbook.customProperties.length)
    findings.push({
      kind: 'custom-properties',
      severity: 'info',
      message: `${workbook.customProperties.length} custom document properties`,
      location: 'Workbook properties',
    });
  for (const sheet of eachSheet(workbook)) {
    if (sheet.hidden)
      findings.push({
        kind: 'hidden-sheet',
        severity: 'warning',
        message: `${sheet.hidden === 2 ? 'Very hidden' : 'Hidden'} sheet “${sheet.name}”`,
        location: sheet.name,
      });
    const hiddenRows = Object.values(sheet.rowData).filter((r) => r.hd).length;
    const hiddenCols = Object.values(sheet.columnData).filter((c) => c.hd).length;
    if (hiddenRows)
      findings.push({
        kind: 'hidden-rows',
        severity: 'info',
        message: `${hiddenRows} hidden rows`,
        location: sheet.name,
      });
    if (hiddenCols)
      findings.push({
        kind: 'hidden-columns',
        severity: 'info',
        message: `${hiddenCols} hidden columns`,
        location: sheet.name,
      });
    for (const [rowKey, cols] of Object.entries(sheet.cellData))
      for (const [colKey, cell] of Object.entries(cols))
        if (cell.f && /\[[^\]]+\]/.test(cell.f))
          findings.push({
            kind: 'external-reference',
            severity: 'warning',
            message: `Formula references an external workbook: ${cell.f}`,
            location: `${sheet.name}!${columnLetters(Number(colKey))}${Number(rowKey) + 1}`,
          });
  }
  for (const defined of workbook.definedNames)
    if (defined.hidden)
      findings.push({
        kind: 'hidden-defined-name',
        severity: 'info',
        message: `Hidden defined name “${defined.name}”`,
        location: 'Name Manager',
      });
  if (workbook.final)
    findings.push({
      kind: 'final',
      severity: 'info',
      message: 'Workbook is marked as final (read-only)',
      location: 'Workbook properties',
    });
  return findings;
}

/** Strip personal info + custom properties; returns a new workbook. */
export function removePersonalInfo(workbook: SheetWorkbook): SheetWorkbook {
  const properties = { ...workbook.properties };
  for (const field of PERSONAL_FIELDS) delete properties[field];
  return { ...workbook, properties, customProperties: [] };
}

export function checkAccessibility(workbook: SheetWorkbook): SheetFileFinding[] {
  const findings: SheetFileFinding[] = [];
  for (const sheet of eachSheet(workbook)) {
    if (/^Sheet\d+$/i.test(sheet.name))
      findings.push({
        kind: 'default-sheet-name',
        severity: 'warning',
        message: `Sheet still has the default name “${sheet.name}”; rename it to describe its content`,
        location: sheet.name,
      });
    const cellCount = Object.values(sheet.cellData).reduce(
      (n, cols) => n + Object.keys(cols).length,
      0,
    );
    if (cellCount === 0 && !sheet.hidden)
      findings.push({
        kind: 'blank-sheet',
        severity: 'info',
        message: `Sheet “${sheet.name}” is blank; delete it or add content`,
        location: sheet.name,
      });
    for (const merge of sheet.mergeData)
      findings.push({
        kind: 'merged-cells',
        severity: 'warning',
        message: `Merged range ${columnLetters(merge.startColumn)}${merge.startRow + 1}:${columnLetters(merge.endColumn)}${merge.endRow + 1} can confuse screen readers`,
        location: sheet.name,
      });
    for (const [rowKey, cols] of Object.entries(sheet.cellData))
      for (const [colKey, cell] of Object.entries(cols)) {
        const style =
          typeof cell.s === 'object'
            ? cell.s
            : typeof cell.s === 'string'
              ? (workbook.styles[cell.s] as Record<string, unknown> | undefined)
              : undefined;
        const font = style?.ff as Record<string, unknown> | undefined;
        const size = typeof font?.sz === 'number' ? font.sz : undefined;
        if (size !== undefined && size < 9 && cell.v !== undefined && cell.v !== null)
          findings.push({
            kind: 'small-text',
            severity: 'warning',
            message: `Text at ${size}pt is below the 9pt readability floor`,
            location: `${sheet.name}!${columnLetters(Number(colKey))}${Number(rowKey) + 1}`,
          });
      }
  }
  return findings;
}

/** Functions introduced after Excel 2007 (unsupported in .xls-era files). */
const MODERN_FUNCTIONS = [
  'XLOOKUP',
  'XMATCH',
  'IFS',
  'SWITCH',
  'TEXTJOIN',
  'MAXIFS',
  'MINIFS',
  'CONCAT',
  'TEXTBEFORE',
  'TEXTAFTER',
  'LET',
  'LAMBDA',
  'FILTER',
  'SORT',
  'UNIQUE',
  'SEQUENCE',
  'RANDARRAY',
];

export function checkCompatibility(workbook: SheetWorkbook): SheetFileFinding[] {
  const findings: SheetFileFinding[] = [];
  for (const sheet of eachSheet(workbook)) {
    if (sheet.name.length > 31)
      findings.push({
        kind: 'sheet-name-length',
        severity: 'error',
        message: `Sheet name “${sheet.name}” exceeds Excel's 31-character limit`,
        location: sheet.name,
      });
    let maxRow = 0;
    let maxCol = 0;
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      maxRow = Math.max(maxRow, Number(rowKey) + 1);
      for (const [colKey, cell] of Object.entries(cols)) {
        maxCol = Math.max(maxCol, Number(colKey) + 1);
        if (!cell.f) continue;
        for (const fn of MODERN_FUNCTIONS)
          if (new RegExp(`(^|[^A-Z0-9_.])${fn}\\s*\\(`, 'i').test(cell.f))
            findings.push({
              kind: 'modern-function',
              severity: 'warning',
              message: `${fn} is not supported in Excel 2007 and earlier`,
              location: `${sheet.name}!${columnLetters(Number(colKey))}${Number(rowKey) + 1}`,
            });
      }
    }
    if (maxRow > 65_536)
      findings.push({
        kind: 'row-limit',
        severity: 'warning',
        message: `Content reaches row ${maxRow}, beyond the .xls limit of 65,536`,
        location: sheet.name,
      });
    if (maxCol > 256)
      findings.push({
        kind: 'column-limit',
        severity: 'warning',
        message: `Content reaches column ${columnLetters(maxCol - 1)}, beyond the .xls limit of IV (256)`,
        location: sheet.name,
      });
    if (sheet.conditionalFormats.some((r) => r.type === 'duplicate' || r.type === 'unique'))
      findings.push({
        kind: 'conditional-format',
        severity: 'info',
        message: 'Duplicate/unique conditional formatting is dropped on xlsx export',
        location: sheet.name,
      });
  }
  if (workbook.customProperties.length)
    findings.push({
      kind: 'custom-properties',
      severity: 'info',
      message: 'Custom properties are kept in Dockflow; xlsx export does not write them',
      location: 'Workbook properties',
    });
  return findings;
}

/** Validate + normalise custom properties (unique names, typed values). */
export function validateCustomProperties(
  properties: SheetCustomProperty[],
): { ok: true; properties: SheetCustomProperty[] } | { ok: false; error: string } {
  const seen = new Set<string>();
  const out: SheetCustomProperty[] = [];
  for (const prop of properties) {
    const name = prop.name.trim();
    if (!name) return { ok: false, error: 'Custom property name must not be empty' };
    if (seen.has(name.toLowerCase()))
      return { ok: false, error: `Duplicate custom property “${name}”` };
    seen.add(name.toLowerCase());
    if (prop.type === 'number') {
      const value = typeof prop.value === 'number' ? prop.value : Number(prop.value);
      if (!Number.isFinite(value))
        return { ok: false, error: `Custom property “${name}” must be a number` };
      out.push({ name, type: prop.type, value });
    } else if (prop.type === 'boolean') {
      const value =
        typeof prop.value === 'boolean'
          ? prop.value
          : /^(true|yes)$/i.test(String(prop.value))
            ? true
            : /^(false|no)$/i.test(String(prop.value))
              ? false
              : null;
      if (value === null)
        return { ok: false, error: `Custom property “${name}” must be yes or no` };
      out.push({ name, type: prop.type, value });
    } else if (prop.type === 'date') {
      const date = new Date(String(prop.value));
      if (Number.isNaN(date.getTime()))
        return { ok: false, error: `Custom property “${name}” must be a date` };
      out.push({ name, type: prop.type, value: date.toISOString().slice(0, 10) });
    } else {
      out.push({ name, type: prop.type, value: String(prop.value) });
    }
  }
  return { ok: true, properties: out };
}
