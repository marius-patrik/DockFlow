import { describe, expect, test } from 'bun:test';
import { emptyBoard, netIdFor } from '../../../packages/client/src/lib/kicad/board';
import { runDrcFull } from '../../../packages/client/src/lib/kicad/board-drc';
import {
  defaultBoardDesignSetup,
  defaultNetClass,
} from '../../../packages/client/src/lib/kicad/board-setup';
import {
  CUSTOM_RULES_EXAMPLE,
  compileCondition,
  conditionMatches,
  customClearanceMm,
  emptyRuleItem,
  parseCustomRules,
  resolveCustomConstraints,
  serializeCustomRules,
} from '../../../packages/client/src/lib/kicad/custom-rules';

const HV = `(version 1)
# high voltage separation
(rule "HV clearance"
  (condition "A.NetClass == 'HV' && B.NetClass == 'LV'")
  (constraint clearance (min 1mm))
  (constraint creepage (min 80mil)))
(rule "HV stricter"
  (condition "A.inNetClass('HV')")
  (constraint clearance (min 1.5mm)))
(rule "power width"
  (condition "A.NetClass == 'Power'")
  (constraint track_width (min 0.5mm) (opt 0.8mm) (max 2mm))
  (constraint via_count (max 4))
  (constraint zone_connection solid))
`;

describe('kicad custom rules (slice 35)', () => {
  test('parse + serialize round-trip, units converted', () => {
    const parsed = parseCustomRules(HV);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rules).toHaveLength(3);
    expect(parsed.rules[0]?.constraints[1]?.min).toBeCloseTo(2.032);
    const again = parseCustomRules(serializeCustomRules(parsed.rules));
    expect(again.errors).toEqual([]);
    expect(again.rules.map((rule) => rule.name)).toEqual(parsed.rules.map((rule) => rule.name));
    expect(again.rules[2]?.constraints[0]).toEqual({
      kind: 'track_width',
      min: 0.5,
      opt: 0.8,
      max: 2,
    });
    expect(parseCustomRules(CUSTOM_RULES_EXAMPLE).errors).toEqual([]);
  });

  test('errors carry lines and never throw', () => {
    const parsed = parseCustomRules(`(version 2)
(rule "x" (condition "A.Bogus == 'y'") (constraint nope (min 1mm)))
(rule "x" (constraint clearance (min 2mm) (max 1mm)))
(rule "y" (condition "A.Net ==") (constraint clearance (min lots)))
(wat 1)
`);
    const messages = parsed.errors.map((error) => error.message).join('\n');
    expect(messages).toContain('version 2');
    expect(messages).toContain('Unknown constraint "nope"');
    expect(messages).toContain('Duplicate rule "x"');
    expect(messages).toContain('min 2 exceeds max 1');
    expect(messages).toContain('Unknown top-level form "wat"');
    expect(parsed.errors.every((error) => error.line >= 1)).toBe(true);
    expect(parseCustomRules('').rules).toEqual([]);
    expect(parseCustomRules('(((').errors.length).toBeGreaterThan(0);
  });

  test('condition language: operators, precedence, functions', () => {
    const a = emptyRuleItem({ net: 'HV_BUS', netClass: 'HV', widthMm: 0.3, reference: 'U1' });
    const b = emptyRuleItem({ net: 'GND', netClass: 'LV', layer: 'B.Cu' });
    expect(conditionMatches("A.NetClass == 'HV' && B.NetClass == 'LV'", a, b)).toBe(true);
    expect(conditionMatches("A.NetClass == 'LV' || B.Layer == 'B.Cu'", a, b)).toBe(true);
    expect(conditionMatches('!(A.Width > 0.5mm)', a)).toBe(true);
    expect(conditionMatches('A.Width < 20mil', a)).toBe(true);
    expect(conditionMatches("A.inNetClass('hv') && A.memberOf('U')", a)).toBe(true);
    expect(conditionMatches("A.existsOnLayer('F.Cu')", a)).toBe(true);
    expect(conditionMatches("B.NetClass == 'LV'", a)).toBe(false);
    expect(compileCondition("A.Net === 'x'").errors.length).toBeGreaterThan(0);
    expect(compileCondition('').errors.length).toBeGreaterThan(0);
  });

  test('resolution: file order, last wins field-wise, provenance', () => {
    const { rules } = parseCustomRules(HV);
    const a = emptyRuleItem({ netClass: 'HV' });
    const b = emptyRuleItem({ netClass: 'LV' });
    const resolved = resolveCustomConstraints(rules, a, b);
    expect(resolved.matching).toEqual(['HV clearance', 'HV stricter']);
    expect(resolved.constraints.clearance?.min).toBe(1.5);
    expect(resolved.constraints.clearance?.rule).toBe('HV stricter');
    expect(resolved.constraints.creepage?.min).toBeCloseTo(2.032);
    const clearance = customClearanceMm(rules, a, b, 0.2);
    expect(clearance.clearanceMm).toBe(1.5);
    expect(clearance.creepageMm).toBeCloseTo(2.032);
  });

  test('DRC enforces clearance, width, hole, edge, length, via count, zone', () => {
    const board = emptyBoard();
    const hv = netIdFor(board, 'HV_BUS');
    const lv = netIdFor(board, 'LV_SIG');
    const power = netIdFor(board, 'VBUS');
    board.tracks.push(
      { uuid: 't1', start: [10, 10], end: [30, 10], width: 0.25, layer: 'F.Cu', netId: hv },
      { uuid: 't2', start: [10, 10.6], end: [30, 10.6], width: 0.25, layer: 'F.Cu', netId: lv },
      { uuid: 't3', start: [10, 20], end: [14, 20], width: 0.2, layer: 'F.Cu', netId: power },
    );
    board.vias.push({
      uuid: 'v1',
      x: 12,
      y: 20,
      size: 0.6,
      drill: 0.15,
      layers: ['F.Cu', 'B.Cu'],
      netId: power,
    });
    board.zones.push({
      uuid: 'z1',
      netId: power,
      layer: 'F.Cu',
      priority: 0,
      clearance: 0.2,
      polygon: [
        [5, 15],
        [35, 15],
        [35, 25],
        [5, 25],
      ],
      name: 'VBUS pour',
      padConnection: 'thermal',
    });
    board.graphics.push(
      { uuid: 'g1', kind: 'line', layer: 'Edge.Cuts', start: [0, 0], end: [40, 0], width: 0.1 },
      { uuid: 'g2', kind: 'line', layer: 'Edge.Cuts', start: [40, 0], end: [40, 30], width: 0.1 },
      { uuid: 'g3', kind: 'line', layer: 'Edge.Cuts', start: [40, 30], end: [0, 30], width: 0.1 },
      { uuid: 'g4', kind: 'line', layer: 'Edge.Cuts', start: [0, 30], end: [0, 0], width: 0.1 },
    );
    const setup = defaultBoardDesignSetup();
    setup.netClasses = [
      defaultNetClass(),
      { ...defaultNetClass('HV'), patterns: ['HV_*'] },
      { ...defaultNetClass('LV'), patterns: ['LV_*'] },
      { ...defaultNetClass('Power'), members: ['VBUS'] },
    ];
    setup.customRules = `${HV}
(rule "holes and edges"
  (condition "A.Type == 'via' || A.Type == 'track'")
  (constraint hole_size (min 0.3mm))
  (constraint edge_clearance (min 12mm)))
(rule "short power"
  (condition "A.Net == 'VBUS'")
  (constraint length (min 50mm)))
`;
    const markers = runDrcFull(board, setup);
    const messages = markers.map((marker) => marker.message).join('\n');
    expect(messages).toContain('custom rule "HV clearance"');
    expect(messages).toContain('track width 0.2mm below 0.5mm');
    expect(messages).toContain('via hole 0.15mm');
    expect(messages).toContain('edge clearance below 12mm');
    expect(messages).toContain('net VBUS length');
    expect(messages).toContain('zone VBUS pour connection thermal, required solid');
    // Without custom rules the HV/LV gap (0.35mm) passes default clearance.
    const plain = runDrcFull(board, { ...setup, customRules: undefined });
    expect(plain.some((marker) => marker.message.includes('HV_BUS'))).toBe(false);
  });
});
