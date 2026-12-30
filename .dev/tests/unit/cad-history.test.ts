import { describe, expect, test } from 'bun:test';
import { applyCadHistory } from '../../../packages/client/src/lib/cad/apply-cad-history';
import { configurationsFromCsv } from '../../../packages/client/src/lib/cad/configurations-from-csv';
import { configurationsToCsv } from '../../../packages/client/src/lib/cad/configurations-to-csv';
import { deleteFeatureWithHealing } from '../../../packages/client/src/lib/cad/delete-feature-with-healing';
import { evaluateCadExpression } from '../../../packages/client/src/lib/cad/evaluate-cad-expression';
import { modelParameters } from '../../../packages/client/src/lib/cad/model-parameters';
import { parametersFromCsv } from '../../../packages/client/src/lib/cad/parameters-from-csv';
import { parametersToCsv } from '../../../packages/client/src/lib/cad/parameters-to-csv';
import { resolveDesignParameters } from '../../../packages/client/src/lib/cad/resolve-design-parameters';
import { snapshotConfiguration } from '../../../packages/client/src/lib/cad/snapshot-configuration';
import { sortParameters } from '../../../packages/client/src/lib/cad/sort-parameters';
import { type CadDesign, defaultCadDesign } from '../../../packages/client/src/lib/cad-types';

describe('cad expressions: units and conditionals', () => {
  test('unit suffixes convert to mm', () => {
    expect(evaluateCadExpression('1in + 2.5cm + 10mm', new Map())).toBeCloseTo(60.4, 9);
    expect(evaluateCadExpression('0.5m / 2', new Map())).toBe(250);
    expect(evaluateCadExpression('sin(90deg)', new Map())).toBeCloseTo(1, 12);
  });

  test('unit mismatch is a named error', () => {
    expect(() => evaluateCadExpression('10mm + 45deg', new Map())).toThrow(/unit mismatch/);
    expect(() => evaluateCadExpression('sin(10mm)', new Map())).toThrow(/expects an angle/);
  });

  test('conditional evaluates only the taken branch', () => {
    const values = new Map([['wall', 3]]);
    expect(evaluateCadExpression('if(wall > 2, wall * 10, 1 / 0)', values)).toBe(30);
    expect(evaluateCadExpression('if(wall <= 2, unknown_name, 7)', values)).toBe(7);
    expect(evaluateCadExpression('if(wall == 3 && wall != 4, 1, 0)', values)).toBe(1);
  });
});

describe('cad parameter resolution', () => {
  test('forward references resolve, cycles are named', () => {
    const design: CadDesign = {
      ...defaultCadDesign(),
      parameters: [
        { name: 'depth', value: 0, expression: 'wall * 2' },
        { name: 'wall', value: 1, unit: 'in' },
      ],
      features: defaultCadDesign().features.map((feature) =>
        feature.kind === 'extrude' ? { ...feature, expressions: { depth: 'depth' } } : feature,
      ),
    };
    const resolved = resolveDesignParameters(design);
    const extrude = resolved.features.find((f) => f.kind === 'extrude');
    expect(extrude?.kind === 'extrude' && extrude.depth).toBeCloseTo(50.8, 9);

    const cyclic: CadDesign = {
      ...defaultCadDesign(),
      parameters: [
        { name: 'a', value: 0, expression: 'b + 1' },
        { name: 'b', value: 0, expression: 'a + 1' },
      ],
    };
    expect(() => resolveDesignParameters(cyclic)).toThrow(/circular.*a -> b -> a/);
  });
});

function historyDesign(): CadDesign {
  const base = defaultCadDesign();
  return {
    ...base,
    parameters: [
      { name: 'wall', value: 4, unit: 'mm', comment: 'wall, outer', favourite: true },
      { name: 'depth', value: 10 },
    ],
    features: [
      ...base.features,
      {
        id: 'fillet-1',
        kind: 'fillet',
        name: 'Fillet1',
        radius: 2,
        edges: 'vertical',
      },
    ],
    configurations: [
      {
        id: 'cfg-big',
        name: 'Big',
        partNumber: 'PN-2',
        parameterValues: { depth: 25, ghost: 1 },
        suppressedFeatureIds: ['fillet-1'],
      },
    ],
    activeConfigurationId: 'cfg-big',
  };
}

describe('cad history: marker, configuration, healing', () => {
  test('configuration overrides parameters and suppression, warns on stale refs', () => {
    const report = applyCadHistory(historyDesign());
    expect(report.warnings.some((w) => w.includes('ghost'))).toBe(true);
    expect(report.document.parameters?.find((p) => p.name === 'depth')?.value).toBe(25);
    const fillet = report.document.features.find((f) => f.id === 'fillet-1');
    expect(fillet?.kind !== 'sketch' && fillet?.suppressed).toBe(true);
  });

  test('timeline marker rolls back later features', () => {
    const report = applyCadHistory({
      ...historyDesign(),
      activeConfigurationId: undefined,
      timelineMarker: 2,
    });
    expect(report.document.features).toHaveLength(2);
    expect(report.rolledBackFeatureIds).toEqual(['fillet-1']);
  });

  test('snapshot captures values and suppression', () => {
    const snapshot = snapshotConfiguration(historyDesign(), 'cfg-1', 'Base');
    expect(snapshot.parameterValues).toEqual({ wall: 4, depth: 10 });
  });

  test('deleting a sketch suppresses dependents and reports healing', () => {
    const { document, healed } = deleteFeatureWithHealing(historyDesign(), 'sketch-1');
    const extrude = document.features.find((f) => f.id === 'extrude-1');
    expect(extrude?.kind !== 'sketch' && extrude?.suppressed).toBe(true);
    expect(healed.some((entry) => entry.includes('Extrude1'))).toBe(true);
  });

  test('model parameters list numeric inputs with renames', () => {
    const design = {
      ...historyDesign(),
      modelParameterNames: { 'extrude-1.depth': 'plateThickness' },
    };
    const entries = modelParameters(design);
    expect(entries.find((e) => e.field === 'depth')?.name).toBe('plateThickness');
    expect(entries.find((e) => e.field === 'radius')?.value).toBe(2);
  });
});

describe('cad parameter and configuration CSV', () => {
  test('parameters round-trip with quoting, units, favourites', () => {
    const parameters = historyDesign().parameters ?? [];
    const parsed = parametersFromCsv(parametersToCsv(parameters));
    expect(parsed).toEqual([
      {
        name: 'wall',
        value: 4,
        unit: 'mm',
        expression: undefined,
        comment: 'wall, outer',
        favourite: true,
      },
      {
        name: 'depth',
        value: 10,
        unit: 'mm',
        expression: undefined,
        comment: undefined,
        favourite: undefined,
      },
    ]);
  });

  test('configurations round-trip through the design table', () => {
    const design = historyDesign();
    const parsed = configurationsFromCsv(configurationsToCsv(design));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.name).toBe('Big');
    expect(parsed[0]!.partNumber).toBe('PN-2');
    expect(parsed[0]!.parameterValues).toEqual({ depth: 25 });
    expect(parsed[0]!.suppressedFeatureIds).toEqual(['fillet-1']);
  });

  test('sort puts favourites first and search filters', () => {
    const sorted = sortParameters(
      [
        { name: 'zeta', value: 1 },
        { name: 'alpha', value: 2, favourite: true },
      ],
      '',
      'name',
    );
    expect(sorted.map((p) => p.name)).toEqual(['alpha', 'zeta']);
    expect(sortParameters(historyDesign().parameters ?? [], 'outer')).toHaveLength(1);
  });
});
