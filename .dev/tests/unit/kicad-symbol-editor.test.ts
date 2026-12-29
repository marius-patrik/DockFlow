import { describe, expect, test } from 'bun:test';
import {
  applyPinTable,
  bgaRowLetter,
  checkSymbol,
  copySymbolToLibrary,
  createSymbol,
  deriveSymbol,
  exportSymbolLibrary,
  fieldsTable,
  importSymbolLibrary,
  libraryTree,
  parsePinList,
  pinTableTsv,
  resolveSymbol,
  searchLibrary,
  sortPins,
  symbolFromPinList,
  unitPins,
  wizardSymbol,
} from '../../../packages/client/src/lib/kicad/symbol-editor';

describe('kicad symbol editor', () => {
  test('create splits pins left/right on grid with default fields', () => {
    const symbol = createSymbol({ name: 'OPAMP', pinCount: 8, unitCount: 2 });
    expect(symbol.libId).toBe('User:OPAMP');
    expect(symbol.pins).toHaveLength(8);
    expect(symbol.pins[0]?.x).toBeLessThan(0);
    expect(symbol.pins[7]?.x).toBeGreaterThan(0);
    expect(symbol.fields.map((f) => f.name)).toContain('Datasheet');
    expect(unitPins(symbol, 1)).toHaveLength(4);
    expect(unitPins(symbol, 2)).toHaveLength(4);
  });

  test('wizards: DIP numbering, QFP sides, BGA JEDEC letters', () => {
    const dip = wizardSymbol({ kind: 'dip', name: 'DIP8', pinCount: 8 });
    const pin5 = dip.pins.find((p) => p.number === '5');
    const pin8 = dip.pins.find((p) => p.number === '8');
    expect(pin5?.y).toBeLessThan(pin8?.y ?? 0); // right side bottom-up
    const qfp = wizardSymbol({ kind: 'qfp', name: 'QFP32', pinCount: 32 });
    expect(new Set(qfp.pins.map((p) => p.angle)).size).toBe(4);
    expect(bgaRowLetter(8)).toBe('J'); // I skipped
    const bga = wizardSymbol({ kind: 'bga', name: 'BGA', rows: 3, cols: 3 });
    expect(bga.pins.map((p) => p.number)).toContain('C3');
  });

  test('derived symbol inherits parent pins on resolve', () => {
    const parent = createSymbol({ name: 'BASE', pinCount: 4 });
    parent.description = 'base';
    const child = deriveSymbol(parent, 'CHILD', { description: 'child' });
    expect(child.pins).toHaveLength(0);
    const resolved = resolveSymbol(child, [parent, child]);
    expect(resolved.pins).toHaveLength(4);
    expect(resolved.description).toBe('child');
    expect(libraryTree([parent, child])[0]?.symbols.find((s) => s.name === 'CHILD')?.derived).toBe(
      true,
    );
  });

  test('pin table TSV round-trip bulk edit, create, delete', () => {
    const symbol = createSymbol({ name: 'T', pinCount: 4 });
    const edited = applyPinTable(
      symbol,
      pinTableTsv(symbol)
        .replace('P1', 'VCC')
        .replace('passive', 'power_in')
        .split('\n')
        .filter((line) => !line.startsWith('4\t'))
        .concat('9\tGND\tpower_in\tline\t0\t-7.62\t-7.62\t180\t2.54')
        .join('\n'),
    );
    expect(edited.pins.map((p) => p.number)).toEqual(['1', '2', '3', '9']);
    expect(edited.pins[0]?.name).toBe('VCC');
    expect(edited.pins[0]?.electricalType).toBe('power_in');
    expect(sortPins(edited, 'name').pins[0]?.name).toBe('GND');
  });

  test('datasheet pin list import both column orders', () => {
    const pins = parsePinList('Pin Name Type\n1 VCC power_in\nGND 2\nA1 GPIO0 bidirectional');
    expect(pins).toEqual([
      { number: '1', name: 'VCC', electricalType: 'power_in' },
      { number: '2', name: 'GND', electricalType: 'passive' },
      { number: 'A1', name: 'GPIO0', electricalType: 'bidirectional' },
    ]);
    expect(symbolFromPinList('X', '1 VCC\n2 GND').pins[1]?.name).toBe('GND');
  });

  test('checker flags duplicates and KLC gaps with severities', () => {
    const symbol = createSymbol({ name: 'BAD', pinCount: 2 });
    symbol.pins[1] = { ...(symbol.pins[1] as object), number: '1' } as (typeof symbol.pins)[1];
    const issues = checkSymbol(symbol);
    expect(issues.some((i) => i.rule === 'pin-duplicate' && i.severity === 'error')).toBe(true);
    expect(issues.some((i) => i.rule === 'description' && i.severity === 'warning')).toBe(true);
  });

  test('search, fields table, copy and library export/import round-trip', () => {
    const symbol = wizardSymbol({ kind: 'dip', name: 'NE555', pinCount: 8 });
    symbol.description = 'Timer';
    symbol.keywords = 'timer oscillator';
    expect(searchLibrary([symbol], 'oscillator')).toHaveLength(1);
    expect(fieldsTable([symbol])[0]?.pinCount).toBe(8);
    expect(copySymbolToLibrary(symbol, 'Mine').libId).toBe('Mine:NE555');
    const text = exportSymbolLibrary([symbol]);
    const imported = importSymbolLibrary(text);
    expect(imported[0]?.pins).toHaveLength(8);
    expect(imported[0]?.description).toBe('Timer');
  });
});
