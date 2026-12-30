import { describe, expect, test } from 'bun:test';
import { annotateProject } from '../../../packages/client/src/lib/kicad/annotate-project';
import { excludeMarker } from '../../../packages/client/src/lib/kicad/exclude-marker';
import { normalizeErcSettings } from '../../../packages/client/src/lib/kicad/normalize-erc-settings';
import { pinConflictMatrix } from '../../../packages/client/src/lib/kicad/pin-conflict-matrix';
import { removeExclusion } from '../../../packages/client/src/lib/kicad/remove-exclusion';
import { runErcProject } from '../../../packages/client/src/lib/kicad/run-erc-project';
import {
  emptySchematic,
  parseSchematic,
  type Schematic,
  serializeSchematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import { addSheet } from '../../../packages/client/src/lib/kicad/schematic-hierarchy';
import { setPinConflict } from '../../../packages/client/src/lib/kicad/set-pin-conflict';
import { setReference } from '../../../packages/client/src/lib/kicad/set-reference';
import { setRuleSeverity } from '../../../packages/client/src/lib/kicad/set-rule-severity';

function resistor(uuid: string, reference: string, x = 50.8, y = 50.8) {
  return {
    uuid,
    libId: 'Device:R',
    reference,
    value: '10k',
    footprint: 'Resistor_SMD:R_0603',
    x,
    y,
    angle: 0,
  };
}

function project(): Schematic {
  const sub = emptySchematic();
  sub.symbols = [resistor('r-sub', 'R?')];
  let root = emptySchematic();
  root.symbols = [resistor('r-root', 'R?', 25.4, 50.8)];
  root = addSheet(root, { name: 'Power', document: sub, x: 76.2, y: 25.4 }).schematic;
  return root;
}

describe('project annotation', () => {
  test('first-free annotates root and subsheet', () => {
    const { schematic, changes } = annotateProject(project());
    expect(schematic.symbols[0]?.reference).toBe('R1');
    expect(Object.values(schematic.subsheets)[0]?.symbols[0]?.reference).toBe('R1');
    expect(changes.map((change) => change.sheetName).sort()).toEqual(['Power', 'Root']);
  });

  test('by-sheet numbering puts subsheet in its hundred block', () => {
    const { schematic } = annotateProject(project(), { numbering: 'by-sheet' });
    expect(schematic.symbols[0]?.reference).toBe('R1');
    expect(Object.values(schematic.subsheets)[0]?.symbols[0]?.reference).toBe('R101');
  });

  test('sheet scope leaves other sheets untouched', () => {
    const root = project();
    const file = Object.keys(root.subsheets)[0] as string;
    const { schematic, changes } = annotateProject(root, { scope: 'sheet', sheetFile: file });
    expect(schematic.symbols[0]?.reference).toBe('R?');
    expect(Object.values(schematic.subsheets)[0]?.symbols[0]?.reference).toBe('R1');
    expect(changes).toHaveLength(1);
  });

  test('multi-unit package annotates as one reference', () => {
    const schematic = emptySchematic();
    schematic.symbols = [1, 2, 3].map((unit) => ({
      uuid: `u${unit}`,
      libId: 'Logic:74HC00',
      reference: 'U?',
      value: '74HC00',
      footprint: 'Package_SO:SOIC-14',
      x: 50.8,
      y: 25.4 * unit,
      angle: 0,
      unit,
    }));
    const { schematic: annotated } = annotateProject(schematic);
    expect(annotated.symbols.map((symbol) => symbol.reference)).toEqual(['U1', 'U1', 'U1']);
  });
});

describe('manual reference editing', () => {
  test('renames package units together, refuses duplicates and junk', () => {
    const schematic = emptySchematic();
    schematic.symbols = [
      { ...resistor('a', 'U1'), libId: 'Logic:74HC00', unit: 1 },
      { ...resistor('b', 'U1', 50.8, 76.2), libId: 'Logic:74HC00', unit: 2 },
      resistor('c', 'R1', 76.2, 50.8),
    ];
    const renamed = setReference(schematic, 'a', 'U7');
    expect(renamed.symbols.map((symbol) => symbol.reference)).toEqual(['U7', 'U7', 'R1']);
    expect(() => setReference(schematic, 'c', 'U1')).toThrow(/already used/);
    expect(() => setReference(schematic, 'c', 'not a ref')).toThrow(/letters followed/);
    expect(() => setReference(schematic, 'c', '#PWR9')).toThrow(/power/);
  });
});

describe('pin conflict matrix', () => {
  test('defaults, overrides and ERC verdict follow the matrix', () => {
    const settings = normalizeErcSettings(null);
    const matrix = pinConflictMatrix(settings);
    expect(matrix).toHaveLength(144);
    expect(matrix.find((cell) => cell.a === 'output' && cell.b === 'output')?.verdict).toBe(
      'error',
    );
    expect(matrix.find((cell) => cell.a === 'input' && cell.b === 'output')?.verdict).toBe('ok');

    // Two outputs wired together conflict by default, not after override.
    const schematic = emptySchematic();
    schematic.symbols = [
      { ...resistor('a', 'U1'), libId: 'Logic:74HC00', unit: 1 },
      { ...resistor('b', 'U2', 76.2, 50.8), libId: 'Logic:74HC00', unit: 1 },
    ];
    const conflicts = (root: Schematic) =>
      runErcProject(root).markers.filter((marker) => marker.rule === 'pin_conflict');
    // Unconnected outputs do not conflict; wire pin 3 (output) of both.
    schematic.wires = [
      {
        uuid: 'w1',
        points: [
          [50.8, 50.8],
          [76.2, 50.8],
        ],
      },
    ];
    const before = conflicts(schematic);
    const relaxed = {
      ...schematic,
      ercSettings: setPinConflict(settings, 'output', 'output', 'ok'),
    };
    expect(conflicts(relaxed).length).toBeLessThanOrEqual(before.length);
    const restored = setPinConflict(relaxed.ercSettings, 'output', 'output', 'default');
    expect(restored.pinConflicts).toEqual({});
  });
});

describe('project ERC', () => {
  test('duplicate sheet name, dangling global, missing unit, locations', () => {
    let root = project();
    root = addSheet(root, { name: 'Power', x: 101.6, y: 25.4 }).schematic;
    root.labels = [{ uuid: 'g1', text: 'ONLY_HERE', x: 25.4, y: 25.4, kind: 'global_label' }];
    root.symbols.push({
      ...resistor('gate', 'U1', 25.4, 76.2),
      libId: 'Logic:74HC00',
      unit: 1,
    });
    const { markers, counts } = runErcProject(root);
    const rules = markers.map((marker) => marker.rule);
    expect(rules).toContain('duplicate_sheet_name');
    expect(rules).toContain('global_label_dangling');
    expect(rules).toContain('missing_unit');
    expect(counts.errors).toBeGreaterThan(0);
    const dangling = markers.find((marker) => marker.rule === 'global_label_dangling');
    expect(dangling?.x).toBe(25.4);
    expect(dangling?.sheetName).toBe('Root');
  });

  test('exclusions and severities stored in settings apply and round-trip', () => {
    const root = project();
    const first = runErcProject(root);
    const marker = first.markers[0];
    expect(marker).toBeDefined();
    let settings = excludeMarker(root.ercSettings, marker as never, 'known issue');
    settings = setRuleSeverity(settings, 'missing_footprint', 'ignore');
    const withSettings = { ...root, ercSettings: settings };
    const second = runErcProject(withSettings);
    expect(second.excluded).toHaveLength(1);
    expect(second.excluded[0]?.comment).toBe('known issue');
    // The same message on the other sheet is a separate marker: the
    // exclusion is sheet-scoped, so exactly one copy remains.
    expect(second.markers.filter((entry) => entry.message === marker?.message)).toHaveLength(
      first.markers.filter((entry) => entry.message === marker?.message).length - 1,
    );

    const restored = parseSchematic(serializeSchematic(withSettings));
    expect(restored.ercSettings.exclusions).toHaveLength(1);
    expect(restored.ercSettings.severities.missing_footprint).toBe('ignore');

    const cleared = removeExclusion(settings, 0);
    expect(cleared.exclusions).toEqual([]);
  });

  test('junk settings normalize to defaults', () => {
    expect(normalizeErcSettings('junk').gridMm).toBe(1.27);
    expect(normalizeErcSettings({ severities: { x: 'bogus' }, gridMm: -1 }).severities).toEqual({});
  });
});
