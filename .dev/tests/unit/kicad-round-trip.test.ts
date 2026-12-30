import { describe, expect, test } from 'bun:test';
import { compareGolden } from '../../../packages/client/src/lib/kicad/compare-golden';
import { detectKicadFile } from '../../../packages/client/src/lib/kicad/detect-kicad-file';
import { KICAD_FIXTURES } from '../../../packages/client/src/lib/kicad/round-trip';
import { roundTripFile } from '../../../packages/client/src/lib/kicad/round-trip-file';
import { runVerification } from '../../../packages/client/src/lib/kicad/run-verification';
import { semanticDiff } from '../../../packages/client/src/lib/kicad/semantic-diff';
import { svgStructureDiff } from '../../../packages/client/src/lib/kicad/svg-structure-diff';
import { upgradeReport } from '../../../packages/client/src/lib/kicad/upgrade-report';

describe('kicad round-trip fidelity (§14)', () => {
  test('detects every file kind, version and KiCad major', () => {
    const kinds = KICAD_FIXTURES.map((f) => detectKicadFile(f.name, f.text).kind);
    expect(kinds).toEqual([
      'schematic',
      'board',
      'project',
      'symbol-library',
      'footprint',
      'design-rules',
      'worksheet',
    ]);
    expect(detectKicadFile('a.kicad_sch', KICAD_FIXTURES[0]!.text).kicadMajor).toBe(8);
    expect(detectKicadFile('a.kicad_pcb', KICAD_FIXTURES[1]!.text).kicadMajor).toBe(9);
  });

  test('KiCad 7 file upgrades with a conversion report', () => {
    const old = KICAD_FIXTURES[0]!.text.replace('(version 20231120)', '(version 20221018)');
    const report = upgradeReport('old.kicad_sch', old);
    expect(report.needsUpgrade).toBe(true);
    expect(report.info.kicadMajor).toBe(7);
    expect(report.notes.join(' ')).toContain('upgrades to 20231120');
    expect(roundTripFile('old.kicad_sch', old).ok).toBe(true);
  });

  test('every fixture round-trips with stable inventory and UUIDs', () => {
    for (const fixture of KICAD_FIXTURES) {
      const report = roundTripFile(fixture.name, fixture.text);
      expect(report.errors).toEqual([]);
      expect(report.inventoryChanges).toEqual([]);
      expect(report.uuidsStable).toBe(true);
      expect(report.unknownNodesPreserved).toBe(true);
      expect(report.diacriticsPreserved).toBe(true);
      expect(report.nanometrePrecision).toBe(true);
      expect(report.ok).toBe(true);
    }
  });

  test('board stackup and pad/property UUIDs survive save', () => {
    const report = roundTripFile('fixture.kicad_pcb', KICAD_FIXTURES[1]!.text);
    expect(report.output).toContain('(stackup');
    expect(report.output).toContain('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(report.output).toContain('88888888-8888-4888-8888-888888888888');
    const second = roundTripFile('fixture.kicad_pcb', report.output);
    expect(semanticDiff(report.output, second.output).identical).toBe(true);
  });

  test('semantic diff ignores formatting, names added/removed/changed', () => {
    const a = '(kicad_sch (version 1) (uuid "x") (label "A" (at 1 2)))';
    const reformatted = '(kicad_sch\n (label "A" (at 1 2))\n (uuid "x") (version 1))';
    expect(semanticDiff(a, reformatted).identical).toBe(true);
    const changed = semanticDiff(a, a.replace('"A"', '"B"'));
    expect(changed.added).toEqual(['label:B']);
    expect(changed.removed).toEqual(['label:A']);
    const moved = semanticDiff(a, a.replace('(at 1 2)', '(at 3 2)'));
    expect(moved.changed.map((c) => c.key)).toEqual(['label:A']);
    const added = semanticDiff(a, `${a.slice(0, -1)} (junction (at 1 2)))`);
    expect(added.added.length).toBe(1);
  });

  test('golden comparison normalises plot dates, finds first difference', () => {
    const expected = ';DRILL file date 2026-01-01T00:00:00.000Z\nX100Y100\n';
    const actual = ';DRILL file date 2026-12-27T19:00:00.000Z\nX100Y100\n';
    expect(compareGolden('a.drl', expected, actual).match).toBe(true);
    const diff = compareGolden('a.drl', expected, actual.replace('X100', 'X200'));
    expect(diff.match).toBe(false);
    expect(diff.firstDifferenceLine).toBe(2);
  });

  test('svg structure diff counts elements', () => {
    const diff = svgStructureDiff('<svg><rect/><text>x</text></svg>', '<svg><rect/></svg>');
    expect(diff.identical).toBe(false);
    expect(diff.differences).toEqual([{ tag: 'text', expected: 1, actual: 0 }]);
  });
});

describe('kicad verification harness (§15)', () => {
  test('fixture corpus passes every check', () => {
    const report = runVerification();
    expect(report.failed).toBe(0);
    expect(report.passed).toBeGreaterThanOrEqual(18);
    expect(report.golden.length).toBe(13);
    expect(report.golden.every((entry) => entry.match)).toBe(true);
    expect(report.checks.some((check) => check.id === 'erc-fixture')).toBe(true);
    expect(report.checks.some((check) => check.id === 'drc-fixture')).toBe(true);
    expect(report.checks.some((check) => check.id === 'visual-diff')).toBe(true);
  });
});
