import { blankWorkbook } from '../src/lib/sheet-model';
import { calculateWorkbook } from '../src/server/sheet-calc';
import { workbookToXlsx, xlsxToWorkbook } from '../src/server/sheet-xlsx';

function assert(condition: unknown, label: string) {
  if (!condition) throw new Error(`FAIL: ${label}`);
  console.log(`ok: ${label}`);
}

const workbook = blankWorkbook('Smoke');
const sheet = workbook.sheets['sheet-1'];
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
const rtSheet = roundTrip.sheets[roundTrip.sheetOrder[0]];
assert(rtSheet.cellData['0']?.['0']?.v === 10, 'xlsx value round-trips');
assert(rtSheet.cellData['0']?.['2']?.f === '=SUM(A1:B1)', 'xlsx formula round-trips');
assert(rtSheet.cellData['0']?.['2']?.v === 42, 'xlsx cached result is server-computed');
assert(rtSheet.mergeData.length === 1, 'xlsx merge round-trips');
assert(
  calculateWorkbook(roundTrip).find((c) => c.ref === 'C1')?.value === 42,
  'round-trip recalculates',
);

console.log('sheet smoke: all ok');
