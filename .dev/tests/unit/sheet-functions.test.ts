import { describe, expect, test } from 'bun:test';
import { calculateWorkbook } from '../../../packages/server/src/sheet-calc';
import {
  SHEET_FUNCTION_CATALOGUE,
  searchSheetFunctions,
} from '../../../plugins/sheet/functions/sheet-function-catalogue';
import { blankWorkbook } from '../../../plugins/sheet/functions/sheet-model';

function calc(formula: string, cells: Record<string, number | string> = {}) {
  const wb = blankWorkbook('t');
  const sheet = wb.sheets[wb.sheetOrder[0]!]!;
  sheet.cellData = { '0': { '0': { f: formula } } };
  for (const [ref, v] of Object.entries(cells)) {
    const m = ref.match(/^([A-Z]+)(\d+)$/)!;
    const col = m[1]!.charCodeAt(0) - 65;
    const row = Number(m[2]) - 1;
    sheet.cellData[String(row)] = { ...sheet.cellData[String(row)], [String(col)]: { v } };
  }
  return calculateWorkbook(wb)[0]!;
}

describe('sheet slice 5 functions', () => {
  test('math breadth', () => {
    expect(calc('=SUMSQ(3,4)').value).toBe(25);
    expect(calc('=MROUND(10,3)').value).toBe(9);
    expect(calc('=CEILING.MATH(4.1,2)').value).toBe(6);
    expect(calc('=FLOOR.MATH(4.9,2)').value).toBe(4);
    expect(calc('=GCD(12,18)').value).toBe(6);
    expect(calc('=LCM(4,6)').value).toBe(12);
    expect(calc('=COMBIN(5,2)').value).toBe(10);
    expect(calc('=SUBTOTAL(9,B1:B3)', { B1: 1, B2: 2, B3: 3 }).value).toBe(6);
    expect(calc('=ROMAN(2026)').value).toBe('MMXXVI');
    expect(calc('=ARABIC("MMXXVI")').value).toBe(2026);
    expect(calc('=MDETERM(B1:C2)', { B1: 1, C1: 2, B2: 3, C2: 4 }).value).toBe(-2);
  });
  test('statistical breadth', () => {
    expect(calc('=GEOMEAN(2,8)').value).toBe(4);
    expect(calc('=PERCENTILE.INC(B1:B4,0.5)', { B1: 1, B2: 2, B3: 3, B4: 4 }).value).toBe(2.5);
    expect(calc('=RANK.EQ(3,B1:B4)', { B1: 1, B2: 2, B3: 3, B4: 4 }).value).toBe(2);
    expect(calc('=SLOPE(B1:B3,C1:C3)', { B1: 2, B2: 4, B3: 6, C1: 1, C2: 2, C3: 3 }).value).toBe(2);
    expect(calc('=CORREL(B1:B3,C1:C3)', { B1: 2, B2: 4, B3: 6, C1: 1, C2: 2, C3: 3 }).value).toBe(
      1,
    );
  });
  test('text/date/lookup', () => {
    expect(calc('=TEXTBEFORE("a-b","-")').value).toBe('a');
    expect(calc('=TEXTAFTER("a-b","-")').value).toBe('b');
    expect(calc('=REGEXTEST("abc123","[0-9]+")').value).toBe(true);
    expect(calc('=NETWORKDAYS(DATE(2026,12,28),DATE(2027,1,1))').value).toBe(5);
    expect(calc('=WORKDAY(DATE(2026,12,25),1)').value).toBe(calc('=DATE(2026,12,28)').value);
    expect(
      calc('=LOOKUP(3,B1:B3,C1:C3)', { B1: 1, B2: 2, B3: 4, C1: 'a', C2: 'b', C3: 'c' }).value,
    ).toBe('b');
    expect(calc('=ADDRESS(2,3)').value).toBe('C2');
  });
  test('financial/engineering/database', () => {
    expect(calc('=NPV(0.1,110)').value).toBeCloseTo(100);
    expect(calc('=PMT(0,10,-1000)').value).toBe(100);
    expect(calc('=IRR(B1:B3)', { B1: -100, B2: 0, B3: 121 }).value).toBeCloseTo(0.1, 6);
    expect(calc('=BIN2DEC("1010")').value).toBe(10);
    expect(calc('=DEC2HEX(255)').value).toBe('FF');
    expect(calc('=CONVERT(1,"km","m")').value).toBe(1000);
    expect(calc('=IMSUM("1+2i","3+4i")').value).toBe('4+6i');
    expect(
      calc('=DSUM(B1:C3,"amt",E1:E2)', {
        B1: 'kind',
        C1: 'amt',
        B2: 'x',
        C2: 5,
        B3: 'y',
        C3: 7,
        E1: 'kind',
        E2: 'x',
      }).value,
    ).toBe(5);
  });
  test('unknown stays #NAME?, catalogue searchable', () => {
    expect(calc('=NOSUCHFN(1)').error).toBe('#NAME?');
    const sheetFunctionCatalogueIds = SHEET_FUNCTION_CATALOGUE.map((entry) => entry.name);
    expect(new Set(sheetFunctionCatalogueIds).size).toBe(sheetFunctionCatalogueIds.length);
    expect([...sheetFunctionCatalogueIds].sort()).toEqual([
      'ABS',
      'ACOS',
      'ADDRESS',
      'AGGREGATE',
      'AND',
      'ARABIC',
      'ASIN',
      'ATAN',
      'AVERAGE',
      'AVERAGEIF',
      'AVERAGEIFS',
      'BIN2DEC',
      'BITAND',
      'BITOR',
      'BITXOR',
      'CEILING.MATH',
      'CHOOSE',
      'CLEAN',
      'COLUMNS',
      'COMBIN',
      'COMPLEX',
      'CONCAT',
      'CONVERT',
      'CORREL',
      'COS',
      'COUNT',
      'COUNTA',
      'COUNTBLANK',
      'COUNTIF',
      'COUNTIFS',
      'DATE',
      'DATEDIF',
      'DATEVALUE',
      'DAVERAGE',
      'DAY',
      'DAYS',
      'DCOUNT',
      'DCOUNTA',
      'DDB',
      'DEC2BIN',
      'DEC2HEX',
      'DEGREES',
      'DELTA',
      'DGET',
      'DMAX',
      'DMIN',
      'DSUM',
      'EDATE',
      'EFFECT',
      'ENCODEURL',
      'EOMONTH',
      'ERF',
      'EVEN',
      'EXACT',
      'EXP',
      'FACT',
      'FALSE',
      'FIND',
      'FLOOR.MATH',
      'FORECAST.ETS',
      'FORECAST.ETS.CONFINT',
      'FORECAST.ETS.SEASONALITY',
      'FORECAST.ETS.STAT',
      'FORECAST.LINEAR',
      'FV',
      'GCD',
      'GEOMEAN',
      'GESTEP',
      'HARMEAN',
      'HEX2DEC',
      'HLOOKUP',
      'HOUR',
      'HYPERLINK',
      'IF',
      'IFERROR',
      'IFNA',
      'IFS',
      'IMABS',
      'IMSUM',
      'INDEX',
      'INT',
      'INTERCEPT',
      'IPMT',
      'IRR',
      'ISBLANK',
      'ISEVEN',
      'ISLOGICAL',
      'ISNUMBER',
      'ISODD',
      'ISOWEEKNUM',
      'ISTEXT',
      'LARGE',
      'LCM',
      'LEFT',
      'LEN',
      'LN',
      'LOG',
      'LOG10',
      'LOOKUP',
      'LOWER',
      'MATCH',
      'MAX',
      'MAXIFS',
      'MDETERM',
      'MEDIAN',
      'MID',
      'MIN',
      'MINIFS',
      'MINUTE',
      'MIRR',
      'MOD',
      'MODE.SNGL',
      'MONTH',
      'MROUND',
      'NA',
      'NETWORKDAYS',
      'NOMINAL',
      'NOT',
      'NOW',
      'NPER',
      'NPV',
      'NUMBERVALUE',
      'ODD',
      'OR',
      'PERCENTILE.INC',
      'PERMUT',
      'PI',
      'PMT',
      'POWER',
      'PPMT',
      'PRODUCT',
      'PROPER',
      'PV',
      'QUARTILE.INC',
      'QUOTIENT',
      'RADIANS',
      'RAND',
      'RANDBETWEEN',
      'RANK.EQ',
      'RATE',
      'REGEXEXTRACT',
      'REGEXREPLACE',
      'REGEXTEST',
      'REPLACE',
      'REPT',
      'RIGHT',
      'ROMAN',
      'ROUND',
      'ROUNDDOWN',
      'ROUNDUP',
      'ROWS',
      'SEARCH',
      'SECOND',
      'SIGN',
      'SIN',
      'SLN',
      'SLOPE',
      'SMALL',
      'SQRT',
      'STDEV.P',
      'STDEV.S',
      'SUBSTITUTE',
      'SUBTOTAL',
      'SUM',
      'SUMIF',
      'SUMIFS',
      'SUMPRODUCT',
      'SUMSQ',
      'SWITCH',
      'SYD',
      'TAN',
      'TEXTAFTER',
      'TEXTBEFORE',
      'TEXTJOIN',
      'TIME',
      'TIMEVALUE',
      'TODAY',
      'TRIM',
      'TRIMMEAN',
      'TRUE',
      'TRUNC',
      'TYPE',
      'UPPER',
      'VALUE',
      'VAR.P',
      'VAR.S',
      'VLOOKUP',
      'WEEKDAY',
      'WEEKNUM',
      'WORKDAY',
      'XLOOKUP',
      'XMATCH',
      'XOR',
      'YEAR',
    ]);
    for (const fn of SHEET_FUNCTION_CATALOGUE)
      expect(searchSheetFunctions(fn.name).map((hit) => hit.name)).toContain(fn.name);
    expect(searchSheetFunctions('vlookup')[0]?.name).toBe('VLOOKUP');
    expect(searchSheetFunctions('', 'Financial').every((f) => f.category === 'Financial')).toBe(
      true,
    );
    const names = new Set(SHEET_FUNCTION_CATALOGUE.map((f) => f.name));
    expect(names.size).toBe(SHEET_FUNCTION_CATALOGUE.length);
  });
});
