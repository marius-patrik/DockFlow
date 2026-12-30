import { describe, expect, test } from 'bun:test';
import { applyForwardAnnotation } from '../../../packages/client/src/lib/kicad/apply-forward-annotation';
import { backAnnotate } from '../../../packages/client/src/lib/kicad/back-annotate';
import {
  emptyBoard,
  instantiateFootprint,
  parseBoard,
  serializeBoard,
} from '../../../packages/client/src/lib/kicad/board';
import { footprintForSymbol } from '../../../packages/client/src/lib/kicad/footprint-for-symbol';
import { planForwardAnnotation } from '../../../packages/client/src/lib/kicad/plan-forward-annotation';
import {
  emptySchematic,
  type PlacedSymbol,
} from '../../../packages/client/src/lib/kicad/schematic';
import { symbolForFootprint } from '../../../packages/client/src/lib/kicad/symbol-for-footprint';
import { syncReportText } from '../../../packages/client/src/lib/kicad/sync-report-text';

const R = 'Resistor_SMD:R_0603_1608Metric';
const C = 'Capacitor_SMD:C_0603_1608Metric';

function symbol(partial: Partial<PlacedSymbol>): PlacedSymbol {
  return {
    uuid: partial.uuid ?? `uuid-${partial.reference ?? 'R1'}`,
    libId: 'Device:R',
    reference: 'R1',
    value: '10k',
    footprint: R,
    x: 0,
    y: 0,
    angle: 0,
    ...partial,
  };
}
function schematicWith(symbols: PlacedSymbol[]) {
  const schematic = emptySchematic();
  schematic.symbols = symbols;
  return schematic;
}

describe('kicad board sync (slice 31)', () => {
  test('forward adds, stamps path, dedupes multi-unit, excludes power/off-board', () => {
    const schematic = schematicWith([
      symbol({ reference: 'U1', uuid: 'u1a', unit: 1, footprint: R }),
      symbol({ reference: 'U1', uuid: 'u1b', unit: 2, footprint: R }),
      symbol({ reference: '#PWR1', footprint: '' }),
      symbol({ reference: 'R9', onBoard: false }),
      symbol({ reference: 'R2', footprint: '' }),
    ]);
    const { board, report } = applyForwardAnnotation(emptyBoard(), schematic);
    expect(board.footprints.map((fp) => fp.reference)).toEqual(['U1']);
    expect(board.footprints[0]?.symbolPath).toBe('/u1a');
    expect(report.added).toEqual(['U1']);
    expect(report.warnings.some((w) => w.includes('R2: no footprint'))).toBe(true);
  });

  test('plan previews without mutating; apply preserves placement', () => {
    const schematic = schematicWith([symbol({ reference: 'R1', value: '4k7' })]);
    const board = emptyBoard();
    const placed = instantiateFootprint(R, 'R1', '10k', 55, 66);
    placed.angle = 90;
    board.footprints = [placed];
    const plan = planForwardAnnotation(board, schematic);
    expect(plan.changed).toContainEqual({
      reference: 'R1',
      field: 'value',
      from: '10k',
      to: '4k7',
    });
    expect(board.footprints[0]?.value).toBe('10k');
    const { board: next } = applyForwardAnnotation(board, schematic);
    expect(next.footprints[0]).toMatchObject({ x: 55, y: 66, angle: 90, value: '4k7' });
  });

  test('match by path survives a reference rename', () => {
    const board = emptyBoard();
    const placed = instantiateFootprint(R, 'R1', '10k', 55, 66);
    placed.symbolPath = '/uuid-R1';
    board.footprints = [placed];
    const schematic = schematicWith([symbol({ reference: 'R7', uuid: 'uuid-R1' })]);
    const byPath = applyForwardAnnotation(board, schematic, { matchBy: 'path' });
    expect(byPath.board.footprints).toHaveLength(1);
    expect(byPath.board.footprints[0]).toMatchObject({ reference: 'R7', x: 55 });
    expect(byPath.report.changed).toContainEqual({
      reference: 'R7',
      field: 'reference',
      from: 'R1',
      to: 'R7',
    });
    const byRef = applyForwardAnnotation(board, schematic, { matchBy: 'reference' });
    expect(byRef.report.added).toEqual(['R7']);
    expect(byRef.report.removed).toEqual(['R1']);
  });

  test('reassign off keeps placed footprint and warns; on replaces pads', () => {
    const board = emptyBoard();
    board.footprints = [instantiateFootprint(R, 'R1', '10k', 10, 10)];
    const schematic = schematicWith([symbol({ reference: 'R1', footprint: C })]);
    const kept = applyForwardAnnotation(board, schematic, { reassignFootprints: false });
    expect(kept.board.footprints[0]?.libId).toBe(R);
    expect(kept.report.warnings.some((w) => w.includes('reassign off'))).toBe(true);
    const swapped = applyForwardAnnotation(board, schematic, { reassignFootprints: true });
    expect(swapped.board.footprints[0]?.libId).toBe(C);
    expect(swapped.report.changed.some((c) => c.field === 'footprint')).toBe(true);
  });

  test('delete-extra off keeps extras; locked extras always kept', () => {
    const board = emptyBoard();
    const extra = instantiateFootprint(R, 'R99', '1k', 10, 10);
    const locked = instantiateFootprint(R, 'R98', '1k', 20, 10);
    locked.locked = true;
    board.footprints = [extra, locked];
    const schematic = schematicWith([]);
    const kept = applyForwardAnnotation(board, schematic, { deleteExtraFootprints: false });
    expect(kept.board.footprints).toHaveLength(2);
    expect(kept.report.keptExtra.sort()).toEqual(['R98', 'R99']);
    const deleted = applyForwardAnnotation(board, schematic, { deleteExtraFootprints: true });
    expect(deleted.board.footprints.map((fp) => fp.reference)).toEqual(['R98']);
    expect(deleted.report.removed).toEqual(['R99']);
    expect(deleted.report.warnings.some((w) => w.includes('locked'))).toBe(true);
  });

  test('back-annotation flows rename/value/footprint, refuses collisions', () => {
    const schematic = schematicWith([
      symbol({ reference: 'R1', uuid: 'a' }),
      symbol({ reference: 'R2', uuid: 'b' }),
    ]);
    const board = emptyBoard();
    const renamed = instantiateFootprint(C, 'R5', '100n', 10, 10);
    renamed.symbolPath = '/a';
    const colliding = instantiateFootprint(R, 'R5', '10k', 20, 10);
    colliding.symbolPath = '/b';
    const orphan = instantiateFootprint(R, 'R77', '1k', 30, 10);
    board.footprints = [renamed, colliding, orphan];
    const { schematic: next, report } = backAnnotate(board, schematic);
    expect(next.symbols[0]).toMatchObject({ reference: 'R5', value: '100n', footprint: C });
    expect(next.symbols[1]?.reference).toBe('R2');
    expect(report.warnings.some((w) => w.includes('refused'))).toBe(true);
    expect(report.warnings.some((w) => w.includes('R77'))).toBe(true);
    const valuesOnly = backAnnotate(board, schematic, { references: false, footprints: false });
    expect(valuesOnly.schematic.symbols[0]?.reference).toBe('R1');
    expect(valuesOnly.schematic.symbols[0]?.value).toBe('100n');
  });

  test('cross-probing both ways, path first', () => {
    const schematic = schematicWith([symbol({ reference: 'R1', uuid: 'a' })]);
    const board = emptyBoard();
    const fp = instantiateFootprint(R, 'R9', '10k', 10, 10);
    fp.symbolPath = '/a';
    board.footprints = [fp];
    const sym = schematic.symbols[0] as PlacedSymbol;
    expect(footprintForSymbol(board, sym)?.reference).toBe('R9');
    expect(symbolForFootprint(schematic, fp)?.reference).toBe('R1');
  });

  test('(path …) round-trips through .kicad_pcb; report text renders', () => {
    const board = emptyBoard();
    const fp = instantiateFootprint(R, 'R1', '10k', 10, 10);
    fp.symbolPath = '/abc-123';
    board.footprints = [fp];
    const parsed = parseBoard(serializeBoard(board));
    expect(parsed.footprints[0]?.symbolPath).toBe('/abc-123');
    const text = syncReportText(planForwardAnnotation(board, schematicWith([])), 'forward');
    expect(text).toContain('Removed: R1');
  });
});
