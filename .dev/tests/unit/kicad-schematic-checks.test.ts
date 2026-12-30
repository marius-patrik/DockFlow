import { describe, expect, test } from 'bun:test';
import { annotateSchematic } from '../../../packages/client/src/lib/kicad/annotate-schematic';
import { ercReport } from '../../../packages/client/src/lib/kicad/erc-report';
import { exportNetlist } from '../../../packages/client/src/lib/kicad/export-netlist';
import { runErcFull } from '../../../packages/client/src/lib/kicad/run-erc-full';
import {
  emptySchematic,
  newUuid,
  type Schematic,
} from '../../../packages/client/src/lib/kicad/schematic';

function divider(): Schematic {
  const schematic = emptySchematic();
  const place = (libId: string, reference: string, value: string, x: number, y: number) => ({
    uuid: newUuid(),
    libId,
    reference,
    value,
    footprint: libId.startsWith('power:') ? '' : 'Resistor_SMD:R_0603',
    x,
    y,
    angle: 0,
  });
  schematic.symbols.push(
    place('power:VCC', '#PWR1', 'VCC', 50, 30),
    place('Device:R', 'R?', '10k', 50, 40),
    place('Device:R', 'R5', '10k', 50, 55),
    place('power:GND', '#PWR2', 'GND', 50, 70),
  );
  const wire = (points: Array<[number, number]>) => ({ uuid: newUuid(), points });
  schematic.wires.push(
    wire([
      [50, 30],
      [50, 36.19],
    ]),
    wire([
      [50, 43.81],
      [50, 51.19],
    ]),
    wire([
      [50, 58.81],
      [50, 70],
    ]),
  );
  schematic.labels.push({ uuid: newUuid(), text: 'MID', x: 50, y: 47.5, kind: 'label' });
  return schematic;
}

describe('annotation', () => {
  test('keeps existing, fills gaps, skips power', () => {
    const { schematic, changes } = annotateSchematic(divider());
    expect(schematic.symbols.map((s) => s.reference)).toEqual(['#PWR1', 'R1', 'R5', '#PWR2']);
    expect(changes).toEqual([{ uuid: schematic.symbols[1]!.uuid, from: 'R?', to: 'R1' }]);
  });

  test('reset renumbers by position without gaps', () => {
    const { schematic } = annotateSchematic(divider(), { existing: 'reset', order: 'y-then-x' });
    expect(schematic.symbols.map((s) => s.reference)).toEqual(['#PWR1', 'R1', 'R2', '#PWR2']);
  });

  test('selected scope only', () => {
    const input = divider();
    const target = input.symbols[1] as { uuid: string };
    const { schematic } = annotateSchematic(input, {
      scope: 'selected',
      selectedUuids: [target.uuid],
      fillGaps: false,
    });
    expect(schematic.symbols[1]?.reference).toBe('R6');
    expect(schematic.symbols[2]?.reference).toBe('R5');
  });
});

describe('ERC', () => {
  test('clean divider has no errors', () => {
    const { schematic } = annotateSchematic(divider());
    const markers = runErcFull(schematic);
    expect(markers.filter((m) => m.severity === 'error')).toEqual([]);
  });

  test('flags unannotated, missing footprint, dangling label, similar labels', () => {
    const schematic = divider();
    (schematic.symbols[1] as { footprint: string }).footprint = '';
    schematic.labels.push(
      { uuid: newUuid(), text: 'MIDD', x: 100, y: 100, kind: 'global_label' },
      { uuid: newUuid(), text: 'mid', x: 110, y: 100, kind: 'label' },
    );
    const rules = runErcFull(schematic).map((m) => m.rule);
    expect(rules).toContain('unannotated_reference');
    expect(rules).toContain('missing_footprint');
    expect(rules).toContain('label_not_connected');
    expect(rules).toContain('similar_labels');
    expect(rules).toContain('net_name_case_conflict');
  });

  test('severity override, ignore and exclusions', () => {
    const schematic = divider();
    const markers = runErcFull(schematic, {
      severities: { unannotated_reference: 'ignore' },
      exclusions: [{ rule: 'wire_endpoint_off_grid' }],
    });
    expect(
      markers
        .map((m) => m.rule)
        .filter((r) => r === 'unannotated_reference' || r === 'wire_endpoint_off_grid'),
    ).toEqual([]);
    expect(ercReport(markers, 'text')).toContain('ERC');
    expect(JSON.parse(ercReport(markers, 'json')).markers).toBeArray();
  });
});

describe('netlist export', () => {
  test('all formats carry components and nets', () => {
    const { schematic } = annotateSchematic(divider());
    for (const format of ['kicad', 'cadstar', 'orcadpcb2', 'pads', 'spice'] as const) {
      const text = exportNetlist(schematic, format);
      expect(text).toContain('R1');
      expect(text).toContain('MID');
    }
    expect(exportNetlist(schematic, 'spice')).toContain('.end');
    expect(exportNetlist(schematic, 'kicad')).toContain('(net (code');
  });
});
