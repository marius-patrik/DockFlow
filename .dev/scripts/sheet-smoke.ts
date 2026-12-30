import { calculateWorkbook } from '../../packages/server/src/sheet-calc';
import { workbookToXlsx, xlsxToWorkbook } from '../../packages/server/src/sheet-xlsx';
import { searchSheetFunctions } from '../../plugins/sheet/functions/sheet-function-catalogue';
import { blankWorkbook } from '../../plugins/sheet/functions/sheet-model';

function assert(condition: unknown, label: string) {
  if (!condition) throw new Error(`FAIL: ${label}`);
  console.log(`ok: ${label}`);
}

const workbook = blankWorkbook('Smoke');
const sheet = workbook.sheets['sheet-1']!;
sheet.cellData = {
  '0': {
    '0': { v: 10, t: 2 },
    '1': { v: 32, t: 2 },
    '2': { f: '=SUM(A1:B1)' },
    '3': { f: '=IF(C1>40,"big","small")' },
    '4': { f: '=AVERAGE(A1:B1)+ROUND(1.234,2)' },
    '5': { f: '=1/0' },
  },
  '1': { '0': { v: 'hello', t: 1 }, '1': { f: '=UPPER(A2)&"!"' } },
};
sheet.mergeData = [{ startRow: 2, startColumn: 0, endRow: 2, endColumn: 1 }];

const computed = calculateWorkbook(workbook);
const byRef = new Map(computed.map((c) => [c.ref, c]));
assert(byRef.get('C1')?.value === 42, 'SUM calculates');
assert(byRef.get('D1')?.value === 'big', 'IF calculates');
assert(Math.abs(Number(byRef.get('E1')?.value) - 22.23) < 1e-9, 'AVERAGE+ROUND calculates');
assert(byRef.get('F1')?.error === '#DIV/0!', 'division error code');
assert(byRef.get('B2')?.value === 'HELLO!', 'text functions calculate');

const bytes = await workbookToXlsx(workbook);
assert(bytes.subarray(0, 2).toString() === 'PK', 'xlsx export is a zip');
const roundTrip = await xlsxToWorkbook(bytes, 'Smoke');
const rtSheet = roundTrip.sheets[roundTrip.sheetOrder[0]!]!;
assert(rtSheet.cellData['0']?.['0']?.v === 10, 'xlsx value round-trips');
assert(rtSheet.cellData['0']?.['2']?.f === '=SUM(A1:B1)', 'xlsx formula round-trips');
assert(rtSheet.cellData['0']?.['2']?.v === 42, 'xlsx cached result is server-computed');
assert(rtSheet.mergeData.length === 1, 'xlsx merge round-trips');
assert(
  calculateWorkbook(roundTrip).find((c) => c.ref === 'C1')?.value === 42,
  'round-trip recalculates',
);

console.log('sheet smoke: all ok');

// Slice 2: functions, CSV/TSV, templates, statistics
import { delimitedToWorkbook } from '../../packages/server/src/delimited-to-workbook';
import { workbookStatistics } from '../../packages/server/src/sheet-templates-workbook-statistics';
import { workbookFromTemplate } from '../../packages/server/src/workbook-from-template';
import { workbookToDelimited } from '../../packages/server/src/workbook-to-delimited';

const wb2 = blankWorkbook('Slice2');
wb2.sheets['sheet-1']!.cellData = {
  '0': {
    '0': { v: 'apple', t: 1 },
    '1': { v: 10, t: 2 },
    '2': { v: 'pear', t: 1 },
    '3': { v: 4, t: 2 },
  },
  '1': {
    '0': { v: 'apple', t: 1 },
    '1': { v: 6, t: 2 },
    '2': { v: 'fig', t: 1 },
    '3': { v: 9, t: 2 },
  },
  '2': {
    '0': { f: '=SUMIF(A1:A2,"apple",B1:B2)' },
    '1': { f: '=COUNTIF(B1:B2,">5")' },
    '2': { f: '=SUMIFS(B1:B2,A1:A2,"apple",B1:B2,">5")' },
    '3': { f: '=VLOOKUP("fig",C1:D2,2,FALSE)' },
    '4': { f: '=XLOOKUP("pear",A1:A2,B1:B2,"none")' },
    '5': { f: '=INDEX(B1:B2,MATCH("fig",C1:C2,0))' },
    '6': { f: '=TEXTJOIN("-",TRUE,A1,C1)' },
    '7': { f: '=MEDIAN(B1:B2,D1:D2)' },
    '8': { f: '=IFS(B1>20,"big",B1>5,"mid",TRUE,"small")' },
    '9': { f: '=YEAR(DATE(2026,12,27))' },
    '10': { f: '=LEFT("hello",2)&MID("hello",3,2)&RIGHT("hello",1)' },
    '11': { f: '=SUMPRODUCT(B1:B2,D1:D2)' },
  },
};
const c2 = new Map(calculateWorkbook(wb2).map((c) => [c.ref, c]));
assert(c2.get('A3')?.value === 16, 'SUMIF');
assert(c2.get('B3')?.value === 2, 'COUNTIF criteria');
assert(c2.get('C3')?.value === 16, 'SUMIFS');
assert(c2.get('D3')?.value === 9, 'VLOOKUP exact');
assert(c2.get('E3')?.value === 'none', 'XLOOKUP fallback');
assert(c2.get('F3')?.value === 6, 'INDEX/MATCH');
assert(c2.get('G3')?.value === 'apple-pear', 'TEXTJOIN');
assert(c2.get('H3')?.value === 7.5, 'MEDIAN');
assert(c2.get('I3')?.value === 'mid', 'IFS');
assert(c2.get('J3')?.value === 2026, 'DATE/YEAR');
assert(c2.get('K3')?.value === 'hello', 'LEFT/MID/RIGHT');
assert(c2.get('L3')?.value === 94, 'SUMPRODUCT');
const csvWb = delimitedToWorkbook(
  'name,amount,note\r\n"a,b",42,"say ""hi"""\r\ntotal,=SUM(B2:B2),TRUE',
  'Csv',
  ',',
);
const csvSheet = csvWb.sheets['sheet-1']!;
assert(csvSheet.cellData['1']?.['0']?.v === 'a,b', 'csv quoted comma');
assert(csvSheet.cellData['1']?.['2']?.v === 'say "hi"', 'csv escaped quote');
assert(csvSheet.cellData['2']?.['1']?.v === 42, 'csv formula calculated');
const csvOut = workbookToDelimited(csvWb, ',');
assert(csvOut.includes('"a,b",42'), 'csv export quoting');
assert(workbookToDelimited(csvWb, '\t').includes('name\tamount'), 'tsv export');
const budget = workbookFromTemplate('budget');
assert(budget.sheets['sheet-1']!.cellData['7']?.['2']?.v === 1056, 'budget template calculates');
assert(workbookStatistics(budget).formulas >= 6, 'statistics counts formulas');
console.log('sheet slice2 smoke: all ok');

// Slice 3: defined names, conditional formatting, data validation
import { isValidDefinedName } from '../../packages/client/src/lib/sheet-model';
import { evaluateConditionalFormats } from '../../packages/server/src/evaluate-conditional-formats';
import { evaluateDataValidations } from '../../packages/server/src/evaluate-data-validations';

const wb3 = blankWorkbook('Slice3');
const s3 = wb3.sheets['sheet-1']!;
s3.cellData = {
  '0': {
    '0': { v: 10, t: 2 },
    '1': { v: 3, t: 2 },
    '2': { f: '=SUM(Prices)+TaxRate' },
    '3': { f: '=Local*2' },
  },
  '1': { '0': { v: 20, t: 2 }, '1': { v: 'x', t: 1 } },
};
wb3.definedNames = [
  { name: 'Prices', refersTo: 'Sheet1!$A$1:$A$2' },
  { name: 'TaxRate', refersTo: '0.5' },
  {
    name: 'Local',
    refersTo: 'Sheet1!$B$1',
    scopeSheetId: 'sheet-1',
    comment: 'scoped',
    hidden: true,
  },
];
const c3 = new Map(calculateWorkbook(wb3).map((c) => [c.ref, c]));
assert(c3.get('C1')?.value === 30.5, 'defined names range+constant');
assert(c3.get('D1')?.value === 6, 'sheet-scoped defined name');
assert(
  isValidDefinedName('My_Name1') && !isValidDefinedName('A1') && !isValidDefinedName('1Bad'),
  'name rules',
);
s3.conditionalFormats = [
  {
    range: { startRow: 0, startColumn: 0, endRow: 1, endColumn: 0 },
    type: 'cellIs',
    operator: 'greaterThan',
    formulae: ['15'],
    priority: 1,
    style: { bg: '#ff0000' },
  },
  {
    range: { startRow: 0, startColumn: 0, endRow: 1, endColumn: 1 },
    type: 'expression',
    formulae: ['$A1>15'],
    priority: 2,
    style: {},
  },
];
const cf = evaluateConditionalFormats(wb3);
assert(
  cf.some((m) => m.ref === 'A2' && m.priority === 1),
  'CF cellIs',
);
assert(
  cf.some((m) => m.ref === 'B2' && m.priority === 2),
  'CF expression relative shift',
);
s3.dataValidations = [
  {
    range: { startRow: 0, startColumn: 1, endRow: 1, endColumn: 1 },
    type: 'whole',
    operator: 'between',
    formulae: ['1', '10'],
    allowBlank: true,
  },
  {
    range: { startRow: 0, startColumn: 0, endRow: 1, endColumn: 0 },
    type: 'list',
    formulae: ['"10,20"'],
    allowBlank: false,
  },
];
const invalid = evaluateDataValidations(wb3);
assert(invalid.length === 1 && invalid[0]!.ref === 'B2', 'validation whole+list');
const bytes3 = await workbookToXlsx(wb3);
const rt3 = await xlsxToWorkbook(bytes3, 'Slice3');
assert(
  rt3.definedNames.some((d) => d.name === 'Prices'),
  'xlsx defined name round-trips',
);
assert(rt3.sheets[rt3.sheetOrder[0]!]!.dataValidations.length >= 1, 'xlsx validation round-trips');
assert(rt3.sheets[rt3.sheetOrder[0]!]!.conditionalFormats.length >= 1, 'xlsx CF round-trips');
console.log('sheet slice3 smoke: all ok');

// Slice 5: extended function library + catalogue.
const wb5 = blankWorkbook('Slice5');
wb5.sheets[wb5.sheetOrder[0]!]!.cellData = {
  '0': { '0': { f: '=NPV(0.1,110)+SUMSQ(3,4)' }, '1': { v: 1 } },
  '1': { '0': { f: '=PERCENTILE.INC(B1:B4,0.5)' }, '1': { v: 2 } },
  '2': { '1': { v: 3 } },
  '3': { '1': { v: 4 } },
};
const calc5 = calculateWorkbook(wb5);
assert(Math.abs((calc5[0]!.value as number) - 125) < 1e-9, 'slice5 NPV+SUMSQ');
assert(calc5[1]!.value === 2.5, 'slice5 PERCENTILE.INC');
assert(searchSheetFunctions('irr')[0]?.name === 'IRR', 'slice5 catalogue search');
console.log('sheet slice5 smoke: all ok');

// Slice 6: workbook properties, inspect/accessibility/compatibility.
import { checkAccessibility } from '../../packages/client/src/lib/check-accessibility';
import { checkCompatibility } from '../../packages/client/src/lib/check-compatibility';
import { inspectWorkbook } from '../../packages/client/src/lib/inspect-workbook';
import { removePersonalInfo } from '../../packages/client/src/lib/remove-personal-info';

const wb6 = blankWorkbook('Slice6');
wb6.properties = { title: 'Budget 2027', author: 'Ada', tags: 'finance', category: 'Reports' };
wb6.customProperties = [{ name: 'Department', type: 'text', value: 'Finance' }];
wb6.sheets[wb6.sheetOrder[0]!]!.cellData = { '0': { '0': { f: '=XLOOKUP(1,A:A,B:B)' } } };
const bytes6 = await workbookToXlsx(wb6);
const rt6 = await xlsxToWorkbook(bytes6, 'Slice6');
assert(rt6.properties.title === 'Budget 2027', 'slice6 xlsx title round-trips');
assert(rt6.properties.author === 'Ada', 'slice6 xlsx author round-trips');
assert(rt6.properties.tags === 'finance', 'slice6 xlsx tags round-trip');
assert(
  inspectWorkbook(wb6).some((f) => f.kind === 'personal-info'),
  'slice6 inspect finds personal info',
);
assert(removePersonalInfo(wb6).properties.author === undefined, 'slice6 personal info removed');
assert(
  checkAccessibility(wb6).some((f) => f.kind === 'default-sheet-name'),
  'slice6 accessibility default sheet name',
);
assert(
  checkCompatibility(wb6).some((f) => f.kind === 'modern-function'),
  'slice6 compatibility XLOOKUP',
);
console.log('sheet slice6 smoke: all ok');

// Slice 7: Find & Replace, Go To, Go To Special.
import { findInWorkbook } from '../../packages/client/src/lib/find-in-workbook';
import { goToSpecial } from '../../packages/client/src/lib/go-to-special';
import { replaceInWorkbook } from '../../packages/client/src/lib/replace-in-workbook';
import { resolveGoTo } from '../../packages/client/src/lib/resolve-go-to';

const wb7 = blankWorkbook('Slice7');
const sheet7 = wb7.sheets[wb7.sheetOrder[0]!]!;
sheet7.cellData = {
  '0': { '0': { v: 'Apple' }, '1': { v: 10 }, '2': { f: 'SUM(B1:B2)', v: 30 } },
  '1': { '0': { v: 'apple pie' }, '1': { v: 20 } },
};
assert(findInWorkbook(wb7, { query: 'apple' }).length === 2, 'slice7 find all');
assert(
  findInWorkbook(wb7, { query: 'SUM', lookIn: 'formulas' })[0]!.ref === 'C1',
  'slice7 find formulas',
);
assert(
  replaceInWorkbook(wb7, { query: 'apple', replacement: 'pear' }).replaced === 2,
  'slice7 replace all',
);
assert(resolveGoTo(wb7, 'B2')?.ref === 'B2', 'slice7 go to');
assert(
  goToSpecial(wb7, { kind: 'precedents', ref: 'C1' }).refs.join(',') === 'B1,B2',
  'slice7 precedents',
);
console.log('sheet slice7 smoke: all ok');

// Slice 8: Sort & Filter, Data Tools.
import { applyFilter } from '../../packages/client/src/lib/apply-filter';
import { removeDuplicates } from '../../packages/client/src/lib/remove-duplicates';
import { setAutoFilter } from '../../packages/client/src/lib/set-auto-filter';
import { sortRange } from '../../packages/client/src/lib/sort-range';
import { textToColumns } from '../../packages/client/src/lib/text-to-columns';

const wb8 = blankWorkbook('Slice8');
const sheet8 = wb8.sheets[wb8.sheetOrder[0]!]!;
sheet8.cellData = {
  '0': { '0': { v: 'Name' }, '1': { v: 'Score' } },
  '1': { '0': { v: 'banana' }, '1': { v: 20 } },
  '2': { '0': { v: 'Apple' }, '1': { v: 30 } },
  '3': { '0': { v: 'Apple' }, '1': { v: 30 } },
};
const sorted8 = sortRange(wb8, { range: 'A1:B4', hasHeaders: true, levels: [{ index: 0 }] });
assert(
  sorted8.workbook.sheets[sorted8.workbook.sheetOrder[0]!]!.cellData['1']?.['0']?.v === 'Apple',
  'slice8 sort A to Z',
);
const filtered8 = applyFilter(setAutoFilter(wb8, { range: 'A1:B4' }).workbook, {
  criteria: { column: 0, kind: 'contains', value: 'apple' },
});
assert(filtered8.visible === 2 && filtered8.hidden === 1, 'slice8 autoFilter contains');
assert(
  removeDuplicates(wb8, { range: 'A1:B4', hasHeaders: true }).removed === 1,
  'slice8 remove duplicates',
);
const wb8b = blankWorkbook('Slice8b');
wb8b.sheets[wb8b.sheetOrder[0]!]!.cellData = { '0': { '0': { v: 'a,42' } } };
assert(
  textToColumns(wb8b, { range: 'A1', delimiters: [','] }).workbook.sheets[wb8b.sheetOrder[0]!]!
    .cellData['0']?.['1']?.v === 42,
  'slice8 text to columns',
);
console.log('sheet slice8 smoke: all ok');

// Slice 9: Clipboard, Paste Special, Fill, Series, AutoSum.
import { autoSum } from '../../packages/client/src/lib/auto-sum';
import { copyCells } from '../../packages/client/src/lib/copy-cells';
import { cutCells } from '../../packages/client/src/lib/cut-cells';
import { fillRange } from '../../packages/client/src/lib/fill-range';
import { pasteCells } from '../../packages/client/src/lib/paste-cells';
import { seriesFill } from '../../packages/client/src/lib/series-fill';

const wb9 = blankWorkbook('Slice9');
const sheet9 = wb9.sheets[wb9.sheetOrder[0]!]!;
sheet9.cellData = {
  '0': { '0': { v: 10, t: 2 }, '1': { v: 20, t: 2 } },
  '1': { '0': { v: 30, t: 2, f: '=A1+B1' }, '1': { v: 'text', t: 1 } },
};
const payload9 = copyCells(wb9, { range: 'A1:B2' }).payload;
const pasted9 = pasteCells(wb9, { payload: payload9, destination: 'D4' });
assert(pasted9.pasted === 4, 'slice9 paste all');
assert(
  pasted9.workbook.sheets[pasted9.workbook.sheetOrder[0]!]!.cellData['4']?.['3']?.f === '=D4+E4',
  'slice9 paste shifts formulas',
);
assert(
  pasteCells(wb9, { payload: payload9, destination: 'D1', mode: 'link' }).workbook.sheets[
    wb9.sheetOrder[0]!
  ]!.cellData['0']?.['3']?.f === '=Sheet1!$A$1',
  'slice9 paste link',
);
assert(cutCells(wb9, { range: 'A1:B2', destination: 'D1' }).moved === 4, 'slice9 cut');
assert(fillRange(wb9, { range: 'A1:B3', direction: 'down' }).filled === 4, 'slice9 fill down');
assert(
  seriesFill(wb9, { range: 'A1:A4', type: 'linear', step: 5 }).workbook.sheets[wb9.sheetOrder[0]!]!
    .cellData['3']?.['0']?.v === 25,
  'slice9 series',
);
assert(autoSum(wb9, { target: 'A3' }).formula === '=SUM(A1:A2)', 'slice9 autoSum');
console.log('sheet slice9 smoke: all ok');

// Slice 10: Cells structural operations.
import { clearRange } from '../../packages/client/src/lib/clear-range';
import { copySheet } from '../../packages/client/src/lib/copy-sheet';
import { deleteRows } from '../../packages/client/src/lib/delete-rows';
import { insertRows } from '../../packages/client/src/lib/insert-rows';
import { insertSheet } from '../../packages/client/src/lib/insert-sheet';
import { renameSheet } from '../../packages/client/src/lib/rename-sheet';
import { setColumnWidth } from '../../packages/client/src/lib/set-column-width';
import { setSheetTabColor } from '../../packages/client/src/lib/set-sheet-tab-color';

const wb10 = blankWorkbook('Slice10');
const sheet10 = wb10.sheets[wb10.sheetOrder[0]!]!;
sheet10.cellData = {
  '0': { '0': { v: 10, t: 2 } },
  '1': { '0': { v: 30, t: 2 } },
  '2': { '0': { v: 40, t: 2, f: '=SUM(A1:A2)' } },
};
const inserted10 = insertRows(wb10, { range: '2:2' });
assert(
  inserted10.workbook.sheets[wb10.sheetOrder[0]!]!.cellData['3']?.['0']?.f === '=SUM(A1:A3)',
  'slice10 insert rows expands range',
);
assert(
  deleteRows(wb10, { range: '1:2' }).workbook.sheets[wb10.sheetOrder[0]!]!.cellData['0']?.['0']
    ?.f === '=SUM(#REF!)',
  'slice10 delete rows #REF!',
);
assert(
  clearRange(wb10, { range: 'A1:A2', mode: 'contents' }).cleared === 2,
  'slice10 clear contents',
);
assert(
  setColumnWidth(wb10, { range: 'A:A', width: 20 }).workbook.sheets[wb10.sheetOrder[0]!]!
    .columnData['0']?.w === 140,
  'slice10 column width',
);
const renamed10 = renameSheet(wb10, { sheetName: 'Sheet1', newName: 'Data' }).workbook;
assert(copySheet(renamed10, { sheetName: 'Data' }).sheetName === 'Data (2)', 'slice10 copy sheet');
assert(insertSheet(renamed10, {}).workbook.sheetOrder.length === 2, 'slice10 insert sheet');
const tabbed10 = setSheetTabColor(renamed10, { sheetName: 'Data', color: '#ff0000' }).workbook;
const tabBytes = await workbookToXlsx(tabbed10);
const tabRoundTrip = await xlsxToWorkbook(tabBytes, 'Slice10');
assert(
  tabRoundTrip.sheets[tabRoundTrip.sheetOrder[0]!]?.tabColor?.toLowerCase() === '#ff0000',
  'slice10 tab colour xlsx round-trips',
);
console.log('sheet slice10 smoke: all ok');

// Slice 11: Home Font/Alignment/Number formatting.
import { applyCellFormat } from '../../packages/client/src/lib/apply-cell-format';
import { formatCatalogue } from '../../packages/client/src/lib/format-catalogue';
import { mergeCells } from '../../packages/client/src/lib/merge-cells';
import { previewNumberFormat } from '../../packages/client/src/lib/preview-number-format';

const wb11 = blankWorkbook('Slice11');
const sheet11 = wb11.sheets[wb11.sheetOrder[0]!]!;
sheet11.cellData = {
  '0': { '0': { v: 'Head', t: 1 }, '1': { v: 1234.567, t: 2 } },
  '1': { '0': { v: 'x', t: 1 }, '1': { v: -42.5, t: 2 } },
};
const formatted11 = applyCellFormat(wb11, {
  range: 'A1:B2',
  format: {
    fontFamily: 'Georgia',
    bold: true,
    underline: 'double',
    fillColor: '#ffff00',
    border: { preset: 'all', style: 'medium', color: '#ff0000' },
    horizontal: 'center',
    vertical: 'middle',
    wrap: true,
    numberFormat: 'accounting',
  },
}).workbook;
const style11 = formatted11.sheets[wb11.sheetOrder[0]!]!.cellData['0']?.['1']?.s as Record<
  string,
  unknown
>;
assert(style11.bl === 1 && style11.ht === 2 && style11.tb === 3, 'slice11 format style');
assert(previewNumberFormat(-42.5, 'accounting') === '$ (42.50)', 'slice11 preview');
assert(formatCatalogue().numberFormats.length > 15, 'slice11 catalogue');
assert(mergeCells(wb11, { range: 'A1:B1', mode: 'center' }).merged === 1, 'slice11 merge');
const formatBytes = await workbookToXlsx(formatted11);
const formatRoundTrip = await xlsxToWorkbook(formatBytes, 'Slice11');
const roundStyle = formatRoundTrip.sheets[formatRoundTrip.sheetOrder[0]!]?.cellData['0']?.['1']
  ?.s as Record<string, unknown> | undefined;
assert(roundStyle?.bl === 1 && roundStyle?.ht === 2, 'slice11 style xlsx round-trips');
assert(
  Boolean((roundStyle?.bd as Record<string, unknown> | undefined)?.t),
  'slice11 border xlsx round-trips',
);
console.log('sheet slice11 smoke: all ok');

import { applyTableStyle } from '../../packages/client/src/lib/apply-table-style';
// Slice 12: Home Styles (cell styles + table styles).
import { applyCellStyle } from '../../packages/client/src/lib/sheet-styles-apply-cell-style';
import { cellStyleCatalogue } from '../../packages/client/src/lib/sheet-styles-cell-style-catalogue';
import { mergeCellStyles } from '../../packages/client/src/lib/sheet-styles-merge-cell-styles';
import { upsertCellStyle } from '../../packages/client/src/lib/sheet-styles-upsert-cell-style';
import { tableStyleCatalogue } from '../../packages/client/src/lib/table-style-catalogue';
import { upsertTableStyle } from '../../packages/client/src/lib/upsert-table-style';

const wb12 = blankWorkbook('Slice12');
const sheet12 = wb12.sheets[wb12.sheetOrder[0]!]!;
sheet12.cellData = {
  '0': { '0': { v: 'Item', t: 1 }, '1': { v: 'Qty', t: 1 } },
  '1': { '0': { v: 'a', t: 1 }, '1': { v: 2, t: 2 } },
  '2': { '0': { v: 'b', t: 1 }, '1': { v: 3, t: 2 } },
};
assert(cellStyleCatalogue().styles.length >= 40, 'slice12 cell style catalogue');
assert(tableStyleCatalogue().styles.length === 60, 'slice12 table style gallery');
const good12 = applyCellStyle(wb12, { range: 'A2', styleName: 'Good' }).workbook;
const goodStyle = good12.sheets[wb12.sheetOrder[0]!]?.cellData['1']?.['0']?.s as Record<
  string,
  unknown
>;
assert((goodStyle.bg as { rgb: string }).rgb === '#c6efce', 'slice12 apply Good style');
const custom12 = upsertCellStyle(good12, { name: 'Mine', fromRange: 'A2' }).workbook;
assert(
  custom12.cellStyles.some((s) => s.name === 'Mine'),
  'slice12 new style from selection',
);
const merged12 = mergeCellStyles(wb12, { source: custom12 });
assert(merged12.added.includes('Mine'), 'slice12 merge styles');
const table12 = applyTableStyle(wb12, {
  range: 'A1:B3',
  styleId: 'medium-2',
  options: { filterButtons: true },
}).workbook;
const header12 = table12.sheets[wb12.sheetOrder[0]!]?.cellData['0']?.['0']?.s as Record<
  string,
  unknown
>;
assert((header12.bg as { rgb: string }).rgb === '#4472c4', 'slice12 table header');
assert(Boolean(table12.sheets[wb12.sheetOrder[0]!]?.autoFilter), 'slice12 filter buttons');
const brand12 = upsertTableStyle(wb12, {
  name: 'Brand',
  headerFill: '#123456',
  headerColor: '#ffffff',
  bandFill: '#ddeeff',
}).workbook;
assert(brand12.tableStyles.length === 1, 'slice12 custom table style');
const styleBytes12 = await workbookToXlsx(table12);
const styleRoundTrip12 = await xlsxToWorkbook(styleBytes12, 'Slice12');
const rtHeader = styleRoundTrip12.sheets[styleRoundTrip12.sheetOrder[0]!]?.cellData['0']?.['0']
  ?.s as Record<string, unknown> | undefined;
assert(rtHeader?.bl === 1, 'slice12 table formatting xlsx round-trips');
console.log('sheet slice12 smoke: all ok');

// Slice 13: Insert > Tables (bound Table objects).
import {
  createTable,
  listTables,
  setCalculatedColumn,
  setTableOptions,
} from '../../plugins/sheet/functions/sheet-tables';

const wb13 = blankWorkbook('Slice13');
const sheet13 = wb13.sheets[wb13.sheetOrder[0]!]!;
sheet13.cellData = {
  '0': { '0': { v: 'Item', t: 1 }, '1': { v: 'Qty', t: 1 }, '2': { v: 'Price', t: 1 } },
  '1': { '0': { v: 'a', t: 1 }, '1': { v: 2, t: 2 }, '2': { v: 10, t: 2 } },
  '2': { '0': { v: 'b', t: 1 }, '1': { v: 3, t: 2 }, '2': { v: 5, t: 2 } },
};
let table13 = createTable(wb13, { range: 'A1:C3', name: 'Sales' }).workbook;
table13 = setTableOptions(table13, { tableName: 'Sales', totalRow: true }).workbook;
table13 = setCalculatedColumn(table13, {
  tableName: 'Sales',
  column: 'Price',
  formula: '=[@Qty]*2',
}).workbook;
const computed13 = new Map(calculateWorkbook(table13).map((c) => [c.ref, c]));
assert(computed13.get('C2')?.value === 4, 'slice13 calculated column this-row ref');
assert(computed13.get('C4')?.value === 10, 'slice13 totals SUBTOTAL structured ref');
const tableBytes = await workbookToXlsx(table13);
const tableRoundTrip = await xlsxToWorkbook(tableBytes, 'Slice13');
assert(listTables(tableRoundTrip).tables[0]?.name === 'Sales', 'slice13 table xlsx round-trips');
console.log('sheet slice13 smoke: all ok');

// Slice 14: Data > Outline & Subtotal.
import { applySubtotals } from '../../packages/client/src/lib/apply-subtotals';
import { groupRange } from '../../packages/client/src/lib/group-range';
import { outlineInfo } from '../../packages/client/src/lib/outline-info';
import { removeSubtotals } from '../../packages/client/src/lib/remove-subtotals';
import { setGroupCollapsed } from '../../packages/client/src/lib/set-group-collapsed';

const wb14 = blankWorkbook('Slice14');
const sheet14 = wb14.sheets[wb14.sheetOrder[0]!]!;
sheet14.cellData = {
  '0': { '0': { v: 'Region', t: 1 }, '1': { v: 'Qty', t: 1 } },
  '1': { '0': { v: 'North', t: 1 }, '1': { v: 10, t: 2 } },
  '2': { '0': { v: 'North', t: 1 }, '1': { v: 20, t: 2 } },
  '3': { '0': { v: 'South', t: 1 }, '1': { v: 5, t: 2 } },
};
const subtotal14 = applySubtotals(wb14, {
  range: 'A1:B4',
  groupByColumn: 'Region',
  columns: ['Qty'],
  pageBreakBetween: true,
});
assert(subtotal14.groups === 2, 'slice14 subtotal groups');
const computed14 = new Map(calculateWorkbook(subtotal14.workbook).map((c) => [c.ref, c]));
assert(computed14.get('B4')?.value === 30, 'slice14 North subtotal computes');
assert(computed14.get('B7')?.value === 35, 'slice14 grand total computes');
const collapsed14 = setGroupCollapsed(subtotal14.workbook, {
  axis: 'rows',
  summaryIndex: 3,
  collapsed: true,
}).workbook;
assert(
  collapsed14.sheets[collapsed14.sheetOrder[0]!]?.rowData['1']?.hd === 1,
  'slice14 collapse hides detail',
);
const outlineBytes = await workbookToXlsx(collapsed14);
const outlineRoundTrip = await xlsxToWorkbook(outlineBytes, 'Slice14');
const rtInfo = outlineInfo(outlineRoundTrip);
assert(rtInfo.maxRowLevel === 2, 'slice14 outline levels xlsx round-trip');
assert(rtInfo.rowBreaks.length === 1, 'slice14 row breaks xlsx round-trip');
const grouped14 = groupRange(wb14, { range: 'A2:A3', axis: 'rows' });
assert(grouped14.info.rowGroups.length === 1, 'slice14 group rows');
const removed14 = removeSubtotals(subtotal14.workbook);
assert(removed14.removed === 3, 'slice14 remove subtotals');
console.log('sheet slice14 smoke: all ok');

// Slice 15: Insert > Links & Symbols.
import { detectHyperlinks } from '../../packages/client/src/lib/detect-hyperlinks';
import { insertSymbol } from '../../packages/client/src/lib/insert-symbol';
import { listHyperlinks } from '../../packages/client/src/lib/list-hyperlinks';
import { resolveHyperlink } from '../../packages/client/src/lib/resolve-hyperlink';
import { searchSymbols } from '../../packages/client/src/lib/search-symbols';
import { setHyperlink } from '../../packages/client/src/lib/set-hyperlink';

const wb15 = blankWorkbook('Slice15');
const sheet15 = wb15.sheets[wb15.sheetOrder[0]!]!;
sheet15.cellData = {
  '0': { '0': { v: 'Docs', t: 1 }, '1': { v: 'https://example.com/docs', t: 1 } },
  '1': { '0': { v: 'Mail', t: 1 }, '1': { v: 'user@example.com', t: 1 } },
};
let linked15 = setHyperlink(wb15, {
  range: 'A1',
  target: 'www.example.com',
  display: 'Example',
  tooltip: 'Open example',
}).workbook;
linked15 = setHyperlink(linked15, {
  range: 'A2',
  kind: 'email',
  target: 'user@example.com',
  subject: 'Hi',
}).workbook;
const detected15 = detectHyperlinks(linked15);
assert(detected15.created === 2, 'slice15 auto-detect URL + email cells');
linked15 = insertSymbol(detected15.workbook, { cell: 'A1', symbol: '©' }).workbook;
assert(searchSymbols({ query: 'copyright' }).symbols[0]?.char === '©', 'slice15 symbol search');
assert(
  resolveHyperlink(linked15, { cell: 'A2' }).action.type === 'email',
  'slice15 email link resolves',
);
const linksBytes = await workbookToXlsx(linked15);
const linksRoundTrip = await xlsxToWorkbook(linksBytes, 'Slice15');
const rtLinks = listHyperlinks(linksRoundTrip).links;
assert(
  rtLinks.some((l) => l.kind === 'web' && l.target === 'https://www.example.com'),
  'slice15 web hyperlink xlsx round-trips',
);
assert(
  rtLinks.some((l) => l.kind === 'email' && l.target.startsWith('mailto:user@example.com')),
  'slice15 email hyperlink xlsx round-trips',
);
assert(
  rtLinks.some((l) => l.tooltip === 'Open example'),
  'slice15 hyperlink tooltip xlsx round-trips',
);
console.log('sheet slice15 smoke: all ok');

// Slice 16: Page Layout > Page Setup & Scale to Fit.
import { applyMarginPreset } from '../../packages/client/src/lib/apply-margin-preset';
import { copyPageSetup } from '../../packages/client/src/lib/copy-page-setup';
import { pageSetupInfo } from '../../packages/client/src/lib/page-setup-info';
import { renderHeaderFooter } from '../../packages/client/src/lib/render-header-footer';
import { setHeaderFooter } from '../../packages/client/src/lib/set-header-footer';
import { setPageBreak } from '../../packages/client/src/lib/set-page-break';
import { setPageSetup } from '../../packages/client/src/lib/set-page-setup';
import { setPrintArea } from '../../packages/client/src/lib/set-print-area';
import { setPrintTitles } from '../../packages/client/src/lib/set-print-titles';

const wb16 = blankWorkbook('Slice16');
const sheet16 = wb16.sheets[wb16.sheetOrder[0]!]!;
if (sheet16) sheet16.cellData = { '0': { '0': { v: 'x', t: 1 } } };
let setup16 = setPageSetup(wb16, {
  patch: {
    orientation: 'landscape',
    paperSize: 'a4',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
  },
}).workbook;
setup16 = applyMarginPreset(setup16, { preset: 'narrow' }).workbook;
setup16 = setPrintArea(setup16, { ranges: ['A1:B2', 'D1:E2'] }).workbook;
setup16 = setPrintTitles(setup16, { rows: '1:1', columns: 'A:A' }).workbook;
setup16 = setPageBreak(setup16, { axis: 'rows', index: 10 }).workbook;
setup16 = setPageBreak(setup16, { axis: 'columns', index: 3 }).workbook;
setup16 = setHeaderFooter(setup16, {
  patch: { oddHeader: '&CPage &P of &N', oddFooter: '&L&A' },
}).workbook;
assert(pageSetupInfo(setup16).summary === 'A4 landscape, fit 1×∞', 'slice16 summary');
assert(
  renderHeaderFooter(setup16, { page: 2, pages: 5 }).header.center === 'Page 2 of 5',
  'slice16 header codes render',
);
const setupBytes = await workbookToXlsx(setup16);
const setupRoundTrip = await xlsxToWorkbook(setupBytes, 'Slice16');
const rtSetup = pageSetupInfo(setupRoundTrip);
assert(rtSetup.setup.orientation === 'landscape', 'slice16 orientation xlsx round-trip');
assert(rtSetup.setup.paperSize === 'a4', 'slice16 paper xlsx round-trip');
assert(rtSetup.setup.margins.left === 0.25, 'slice16 narrow margins xlsx round-trip');
assert(rtSetup.printAreaRefs.join(',') === 'A1:B2,D1:E2', 'slice16 print area xlsx round-trip');
assert(rtSetup.setup.printTitles.rows?.end === 0, 'slice16 print titles xlsx round-trip');
assert(rtSetup.rowBreaks[0] === 10, 'slice16 row break xlsx round-trip');
assert(rtSetup.setup.columnBreaks[0] === 3, 'slice16 column break xlsx round-trip');
assert(
  rtSetup.setup.headerFooter.oddHeader === '&CPage &P of &N',
  'slice16 header xlsx round-trip',
);
assert(copyPageSetup(setup16, {}).copiedTo.length === 0, 'slice16 copy with one sheet');
console.log('sheet slice16 smoke: all ok');

import { buildThemeFile, parseThemeFile } from '../../packages/server/src/sheet-theme-file';
// Slice 17: Page Layout > Themes.
import { applyTheme } from '../../packages/client/src/lib/apply-theme';
import { saveCustomTheme } from '../../packages/client/src/lib/save-custom-theme';
import { setThemeColors } from '../../packages/client/src/lib/set-theme-colors';
import { themeInfo } from '../../packages/client/src/lib/theme-info';
import { buildThemeFile } from '../../packages/server/src/build-theme-file';
import { parseThemeFile } from '../../packages/server/src/parse-theme-file';

const wb17 = blankWorkbook('Slice17');
const sheet17 = wb17.sheets[wb17.sheetOrder[0]!]!;
if (sheet17) {
  sheet17.tabColor = '#4472c4';
  sheet17.cellData = {
    '0': { '0': { v: 'head', t: 1, s: { ff: 'Calibri Light', bg: { rgb: '#4472c4' } } } },
  };
}
let themed17 = applyTheme(wb17, { themeId: 'Facet' });
assert(themed17.workbook.theme.name === 'Facet', 'slice17 gallery apply');
assert(themed17.recoloured >= 2 && themed17.refonted >= 1, 'slice17 recolour/refont counts');
themed17 = setThemeColors(themed17.workbook, { colors: { accent1: '#123abc' } });
assert(themed17.workbook.theme.colors.accent1 === '#123abc', 'slice17 custom colour');
const saved17 = saveCustomTheme(themed17.workbook, { name: 'Smoke Theme' }).workbook;
assert(themeInfo(saved17).customThemes.length === 1, 'slice17 custom theme saved');
const themeBytes = await workbookToXlsx(saved17);
const themeRoundTrip = await xlsxToWorkbook(themeBytes, 'Slice17');
assert(themeRoundTrip.theme.name === 'Smoke Theme', 'slice17 theme name xlsx round-trip');
assert(themeRoundTrip.theme.colors.accent1 === '#123abc', 'slice17 theme colour xlsx round-trip');
assert(
  themeRoundTrip.theme.majorFont === saved17.theme.majorFont,
  'slice17 theme font xlsx round-trip',
);
const thmx = await buildThemeFile(saved17);
assert(thmx.fileName === 'Smoke Theme.thmx', 'slice17 thmx file name');
const parsedThmx = await parseThemeFile(Buffer.from(thmx.dataBase64, 'base64'));
assert(
  parsedThmx.name === 'Smoke Theme' && parsedThmx.colors.accent1 === '#123abc',
  'slice17 thmx round-trip',
);
console.log('sheet slice17 smoke: all ok');

import { cellStyleFromSelection } from '../../packages/client/src/lib/cell-style-from-selection';
import { listCellStyles } from '../../packages/client/src/lib/list-cell-styles';
// Slice 15: Home Styles cell styles.
// Home Styles: named cell styles core (.agents/notes/requirements/sheet-cell-styles.md).
import {
  applyCellStyle as applyCellStyle15,
  applyCellStyle as applyNamedCellStyle,
} from '../../packages/client/src/lib/sheet-cell-styles-apply-cell-style';
import { cellStyleCatalogue as namedCellStyleCatalogue } from '../../packages/client/src/lib/sheet-cell-styles-cell-style-catalogue';
import { deleteCellStyle } from '../../packages/client/src/lib/sheet-cell-styles-delete-cell-style';
import { duplicateCellStyle } from '../../packages/client/src/lib/sheet-cell-styles-duplicate-cell-style';
import {
  mergeCellStyles as mergeCellStyles15,
  mergeCellStyles as mergeNamedCellStyles,
} from '../../packages/client/src/lib/sheet-cell-styles-merge-cell-styles';
import {
  upsertCellStyle as upsertCellStyle15,
  upsertCellStyle as upsertNamedCellStyle,
} from '../../packages/client/src/lib/sheet-cell-styles-upsert-cell-style';

{
  const wb15 = blankWorkbook('Slice15');
  const sheet15 = wb15.sheets[wb15.sheetOrder[0]!]!;
  sheet15.cellData = {
    '0': { '0': { v: 'Head', t: 1 }, '1': { v: 42, t: 2 } },
    '1': { '0': { v: 'x', t: 1 } },
  };
  assert(
    listCellStyles(wb15).some((s) => s.name === 'Good'),
    'slice15 catalogue',
  );
  const good15 = applyCellStyle15(wb15, { range: 'A1:B1', styleName: 'Good' });
  assert(good15.applied === 2, 'slice15 apply count');
  const custom15 = upsertCellStyle15(good15.workbook, {
    name: 'Smoke Style',
    format: { fillColor: '#ddeeff', bold: true, numberFormat: '0.00' },
    protection: { locked: false, hidden: true },
  }).workbook;
  const applied15 = applyCellStyle15(custom15, { range: 'B1', styleName: 'Smoke Style' }).workbook;
  assert(
    duplicateCellStyle(applied15, { sourceName: 'Smoke Style' }).name === 'Smoke Style Copy',
    'slice15 duplicate',
  );
  assert(
    cellStyleFromSelection(applied15, { range: 'B1', name: 'From B1' }).style.format.fillColor ===
      '#ddeeff',
    'slice15 from selection',
  );
  assert(deleteCellStyle(applied15, { name: 'Good' }).unassigned === 1, 'slice15 delete unassigns');
  const merged15 = mergeCellStyles15(wb15, { sourceWorkbook: applied15 });
  assert(merged15.added.includes('Smoke Style'), 'slice15 merge adds');
  const styleBytes = await workbookToXlsx(applied15);
  const styleRoundTrip = await xlsxToWorkbook(styleBytes, 'Slice15');
  assert(
    styleRoundTrip.cellStyles.some(
      (s) => s.name === 'Smoke Style' && s.format.fillColor === '#ddeeff' && s.protection?.hidden,
    ),
    'slice15 named style definition xlsx round-trips',
  );
  assert(
    styleRoundTrip.cellStyleAssignments[styleRoundTrip.sheetOrder[0]!]?.['0,1'] === 'Smoke Style',
    'slice15 assignment xlsx round-trips',
  );
  assert(
    styleRoundTrip.cellStyleAssignments[styleRoundTrip.sheetOrder[0]!]?.['0,0'] === 'Good',
    'slice15 built-in assignment xlsx round-trips',
  );
  console.log('sheet slice15 smoke: all ok');
}

// Home Styles: cell styles core (.agents/notes/requirements/sheet-cell-styles.md).
let wbStyles = blankWorkbook('CellStyles');
wbStyles.sheets[wbStyles.sheetOrder[0]!]!.cellData = {
  '0': { '0': { v: 'x', t: 1 }, '1': { v: 2, t: 2 } },
  '1': { '0': { v: 'y', t: 1 } },
};
assert(
  namedCellStyleCatalogue().styles.some((style) => style.name === 'Check Cell'),
  'cell styles catalogue has built-ins',
);
wbStyles = applyNamedCellStyle(wbStyles, { range: 'A1:B1', styleName: 'Good' }).workbook;
wbStyles = upsertNamedCellStyle(wbStyles, {
  name: 'Brand',
  format: { bold: true, fillColor: '#123456', fontColor: '#ffffff', numberFormat: '0.00%' },
  protection: { locked: false, hidden: true },
}).workbook;
wbStyles = applyNamedCellStyle(wbStyles, { range: 'A2', styleName: 'Brand' }).workbook;
wbStyles = cellStyleFromSelection(wbStyles, { range: 'A1', name: 'Captured Good' }).workbook;
wbStyles = deleteCellStyle(wbStyles, { name: 'Bad' }).workbook;
const mergedStyles = mergeNamedCellStyles(blankWorkbook('MergeTarget'), {
  source: wbStyles,
  onConflict: 'rename',
});
assert(
  mergedStyles.outcomes.some((o) => o.name === 'Brand' && o.action === 'added'),
  'cell styles merge adds custom style',
);
const cellStyleBytes = await workbookToXlsx(wbStyles);
const cellStyleRoundTrip = await xlsxToWorkbook(cellStyleBytes, 'CellStyles');
assert(
  cellStyleRoundTrip.cellStyles.some((style) => style.name === 'Brand'),
  'cell style definition xlsx round-trips',
);
assert(
  cellStyleRoundTrip.cellStyleAssignments[cellStyleRoundTrip.sheetOrder[0]!]?.['0,0'] ===
    'Captured Good' &&
    cellStyleRoundTrip.cellStyleAssignments[cellStyleRoundTrip.sheetOrder[0]!]?.['0,1'] === 'Good',
  'captured style assignment xlsx round-trips',
);
assert(
  cellStyleRoundTrip.deletedBuiltInCellStyles.includes('Bad'),
  'deleted built-in cell style xlsx round-trips',
);
console.log('sheet cell styles smoke: all ok');
