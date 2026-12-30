import { describe, expect, test } from 'bun:test';
import { emptyBoard, netIdFor } from '../../../packages/client/src/lib/kicad/board';
import {
  CUSTOM_RULES_EXAMPLE,
  compileCondition,
  conditionMatches,
  customClearanceMm,
  emptyRuleItem,
  parseCustomRules,
  resolveCustomConstraints,
  serializeCustomRules,
  uncoupledLengthMm,
} from '../../../packages/client/src/lib/kicad/custom-rules';
import { defaultBoardDesignSetup } from '../../../packages/client/src/lib/kicad/default-board-design-setup';
import { defaultNetClass } from '../../../packages/client/src/lib/kicad/default-net-class';
import { runDrcFull } from '../../../packages/client/src/lib/kicad/run-drc-full';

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

describe('kicad custom rules depth: layer, severity, extended constraints', () => {
  const Depth = `(version 1)
(rule "front annular"
  (layer "F.Cu")
  (severity warning)
  (condition "A.Type == 'via'")
  (constraint annular_width (min 200um)))
(rule "no vias in keepout net"
  (condition "A.Net == 'KEEPOUT'")
  (constraint disallow via hole))
(rule "text and thermal"
  (condition "A.Type == 'text' || A.Type == 'zone'")
  (constraint text_height (min 1mm))
  (constraint text_thickness (min 0.15mm))
  (constraint thermal_relief_gap (min 0.6mm))
  (constraint thermal_spoke_width (min 0.6mm))
  (constraint min_resolved_spokes (min 6)))
(rule "holes apart"
  (condition "A.Type == 'hole'")
  (constraint hole_to_hole (min 1mm))
  (constraint physical_hole_clearance (min 2mm)))
(rule "same net spacing"
  (condition "A.Net == 'GND'")
  (constraint physical_clearance (min 1mm)))
(rule "ignored width"
  (severity ignore)
  (condition "A.Net == 'GND'")
  (constraint track_width (min 5mm)))
`;

  test('layer/severity/disallow parse + serialize round-trip, um units', () => {
    const parsed = parseCustomRules(Depth);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rules[0]?.layers).toEqual(['F.Cu']);
    expect(parsed.rules[0]?.severity).toBe('warning');
    expect(parsed.rules[0]?.constraints[0]?.min).toBeCloseTo(0.2);
    expect(parsed.rules[1]?.constraints[0]?.value).toBe('via hole');
    const again = parseCustomRules(serializeCustomRules(parsed.rules));
    expect(again.errors).toEqual([]);
    expect(again.rules.map((rule) => [rule.layers, rule.severity])).toEqual(
      parsed.rules.map((rule) => [rule.layers, rule.severity]),
    );
    expect(again.rules[4]?.constraints[0]?.kind).toBe('physical_clearance');
    const bad = parseCustomRules(
      `(version 1)\n(rule "x" (severity fatal) (condition "A.Net == 'GND'") (constraint disallow banana))`,
    );
    expect(bad.errors.map((error) => error.message).join('\n')).toContain('unknown severity');
    expect(bad.errors.map((error) => error.message).join('\n')).toContain('disallow needs');
  });

  test('layer scope gates resolution; severity rides the constraint', () => {
    const { rules } = parseCustomRules(Depth);
    const front = resolveCustomConstraints(
      rules,
      emptyRuleItem({ type: 'via', layer: 'F.Cu', net: 'GND' }),
    );
    expect(front.constraints.annular_width?.severity).toBe('warning');
    const back = resolveCustomConstraints(
      rules,
      emptyRuleItem({ type: 'via', layer: 'B.Cu', net: 'GND' }),
    );
    expect(back.matching).toEqual(['same net spacing', 'ignored width']);
    expect(back.constraints.annular_width).toBeUndefined();
  });

  test('DRC enforces annular, disallow, text, thermal, hole and physical rules', () => {
    const board = emptyBoard();
    const gnd = netIdFor(board, 'GND');
    const keepout = netIdFor(board, 'KEEPOUT');
    board.tracks.push(
      { uuid: 'g1', start: [10, 10], end: [30, 10], width: 0.25, layer: 'F.Cu', netId: gnd },
      { uuid: 'g2', start: [10, 10.6], end: [30, 10.6], width: 0.25, layer: 'F.Cu', netId: gnd },
      { uuid: 'g3', start: [10, 21.5], end: [30, 21.5], width: 0.25, layer: 'F.Cu', netId: gnd },
    );
    board.vias.push(
      { uuid: 'v1', x: 12, y: 20, size: 0.6, drill: 0.4, layers: ['F.Cu', 'B.Cu'], netId: gnd },
      { uuid: 'v2', x: 12.8, y: 20, size: 0.6, drill: 0.3, layers: ['F.Cu', 'B.Cu'], netId: gnd },
      { uuid: 'v3', x: 20, y: 20, size: 0.8, drill: 0.3, layers: ['F.Cu', 'B.Cu'], netId: keepout },
    );
    board.zones.push({
      uuid: 'z1',
      netId: gnd,
      layer: 'F.Cu',
      priority: 0,
      clearance: 0.2,
      polygon: [
        [5, 15],
        [35, 15],
        [35, 25],
        [5, 25],
      ],
      name: 'GND pour',
      thermalGap: 0.5,
      thermalBridgeWidth: 0.4,
      thermalSpokes: 4,
    });
    board.graphics.push({
      uuid: 't1',
      kind: 'text',
      layer: 'F.SilkS',
      start: [10, 5],
      end: [20, 5],
      width: 0.1,
      text: 'REV A',
      fontSize: 0.8,
      thickness: 0.1,
    });
    const setup = defaultBoardDesignSetup();
    setup.customRules = Depth;
    const markers = runDrcFull(board, setup);
    const messages = markers.map((marker) => marker.message).join('\n');
    expect(messages).toContain('via annular width 0.100mm');
    expect(messages).toContain('via disallowed here (via KEEPOUT)');
    expect(messages).toContain('text height 0.8mm');
    expect(messages).toContain('text thickness 0.1mm');
    expect(messages).toContain('thermal relief gap 0.5mm');
    expect(messages).toContain('thermal spoke width 0.4mm');
    expect(messages).toContain('has 4 resolved spokes, minimum 6');
    expect(messages).toContain('hole-to-hole');
    expect(messages).toContain('physical clearance');
    expect(messages).toContain('physical hole clearance');
    // Severity: annular rule is warning, ignored track-width rule is silent.
    const annular = markers.find((marker) => marker.message.includes('annular width'));
    expect(annular?.severity).toBe('warning');
    expect(
      [
        ...new Set(
          markers.flatMap((marker) =>
            [...marker.message.matchAll(/Custom rule "([^"]+)"/g)].map((match) => match[1]),
          ),
        ),
      ].sort(),
    ).toEqual([
      'front annular',
      'holes apart',
      'no vias in keepout net',
      'same net spacing',
      'text and thermal',
    ]);
  });
});

describe('kicad custom rules: via_hole + diff_pair_uncoupled (row 33)', () => {
  const Rules = `(version 1)
(rule "via drills"
  (condition "A.Type == 'via'")
  (constraint via_hole (min 0.3mm) (max 0.6mm)))
(rule "usb coupling"
  (condition "A.Net == 'USB_P'")
  (constraint diff_pair_uncoupled (max 5mm)))
(rule "hdmi coupling"
  (condition "A.Net == 'HDMI_P'")
  (constraint diff_pair_uncoupled (max 5mm)))
`;

  test('parse + serialize round-trip carries both kinds', () => {
    const parsed = parseCustomRules(Rules);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rules[0]?.constraints[0]).toEqual({ kind: 'via_hole', min: 0.3, max: 0.6 });
    expect(parsed.rules[1]?.constraints[0]).toEqual({ kind: 'diff_pair_uncoupled', max: 5 });
    const again = parseCustomRules(serializeCustomRules(parsed.rules));
    expect(again.errors).toEqual([]);
    expect(again.rules.map((rule) => rule.constraints[0]?.kind)).toEqual([
      'via_hole',
      'diff_pair_uncoupled',
      'diff_pair_uncoupled',
    ]);
  });

  test('uncoupled length: partner within coupled gap couples, far partner does not', () => {
    const side = [
      {
        start: [0, 0] as [number, number],
        end: [10, 0] as [number, number],
        width: 0.2,
        layer: 'F.Cu',
      },
    ];
    const near = [
      {
        start: [0, 0.35] as [number, number],
        end: [10, 0.35] as [number, number],
        width: 0.2,
        layer: 'F.Cu',
      },
    ];
    const far = [
      {
        start: [0, 5] as [number, number],
        end: [10, 5] as [number, number],
        width: 0.2,
        layer: 'F.Cu',
      },
    ];
    const otherLayer = [{ ...(near[0] as (typeof near)[number]), layer: 'B.Cu' }];
    expect(uncoupledLengthMm(side, near, 0.2)).toBe(0);
    expect(uncoupledLengthMm(side, far, 0.2)).toBe(10);
    expect(uncoupledLengthMm(side, otherLayer, 0.2)).toBe(10);
    expect(uncoupledLengthMm(side, [], 0.2)).toBe(10);
  });

  test('DRC enforces via_hole on vias only and uncoupled max per pair side', () => {
    const board = emptyBoard();
    const usbP = netIdFor(board, 'USB_P');
    const usbN = netIdFor(board, 'USB_N');
    const hdmiP = netIdFor(board, 'HDMI_P');
    const hdmiN = netIdFor(board, 'HDMI_N');
    board.tracks.push(
      // USB pair routed 10mm apart: both 20mm sides fully uncoupled.
      { uuid: 'u1', start: [10, 10], end: [30, 10], width: 0.2, layer: 'F.Cu', netId: usbP },
      { uuid: 'u2', start: [10, 20], end: [30, 20], width: 0.2, layer: 'F.Cu', netId: usbN },
      // HDMI pair at 0.15mm edge gap (inside the 0.2mm class gap): coupled.
      { uuid: 'h1', start: [10, 30], end: [30, 30], width: 0.2, layer: 'F.Cu', netId: hdmiP },
      { uuid: 'h2', start: [10, 30.35], end: [30, 30.35], width: 0.2, layer: 'F.Cu', netId: hdmiN },
    );
    board.vias.push(
      { uuid: 'v1', x: 12, y: 10, size: 0.6, drill: 0.2, layers: ['F.Cu', 'B.Cu'], netId: usbP },
      { uuid: 'v2', x: 14, y: 10, size: 0.9, drill: 0.45, layers: ['F.Cu', 'B.Cu'], netId: usbP },
    );
    board.footprints.push({
      uuid: 'fp1',
      libId: 'Connector:PinHeader',
      reference: 'J1',
      value: 'HDR',
      x: 40,
      y: 10,
      angle: 0,
      layer: 'F.Cu',
      courtyardWidth: 3,
      courtyardHeight: 3,
      pads: [
        {
          number: '1',
          type: 'thru_hole',
          shape: 'circle',
          x: 0,
          y: 0,
          width: 1.6,
          height: 1.6,
          drill: 0.2,
          layers: ['F.Cu', 'B.Cu'],
          netId: usbP,
        },
      ],
    });
    const setup = defaultBoardDesignSetup();
    setup.customRules = Rules;
    const custom = runDrcFull(board, setup).filter((marker) => marker.rule === 'custom_rule');
    expect(custom.map((marker) => marker.message).sort()).toEqual([
      'Custom rule "usb coupling": diff pair USB uncoupled length 20.00mm > 5mm on USB_N (segment-granular, coupled within 0.2mm gap)',
      'Custom rule "usb coupling": diff pair USB uncoupled length 20.00mm > 5mm on USB_P (segment-granular, coupled within 0.2mm gap)',
      'Custom rule "via drills": via drill 0.2mm outside 0.3–0.6mm (via_hole, USB_P)',
    ]);
  });
});

describe('kicad custom rules condition parity: A/B compare, wildcards, aliases', () => {
  test('property-to-property comparisons (A.Net != B.Net and friends)', () => {
    const a = emptyRuleItem({ net: 'USB_DP', netClass: 'USB', widthMm: 0.3, reference: 'U1' });
    const b = emptyRuleItem({ net: 'USB_DM', netClass: 'USB', widthMm: 0.2, reference: 'U2' });
    expect(conditionMatches('A.Net != B.Net', a, b)).toBe(true);
    expect(conditionMatches('A.Net == B.Net', a, b)).toBe(false);
    expect(conditionMatches('A.NetClass == B.NetClass && A.Width > B.Width', a, b)).toBe(true);
    expect(conditionMatches('B.Width >= A.Width', a, b)).toBe(false);
    expect(conditionMatches('A.Net != B.Net', a)).toBe(false);
    expect(compileCondition('A.Net != B.Bogus').errors.join(' ')).toContain(
      'Unknown condition property B.Bogus',
    );
    expect(compileCondition('A.Width == B.Net').errors.join(' ')).toContain('Type mismatch');
    const parsed = parseCustomRules(
      `(version 1)\n(rule "via spacing" (condition "A.Type == 'Via' && B.Type == 'Via' && A.Net != B.Net") (constraint hole_to_hole (min 0.254mm)))`,
    );
    expect(parsed.errors).toEqual([]);
    expect(parsed.rules).toHaveLength(1);
  });

  test('wildcard string equality and KiCad aliases', () => {
    const a = emptyRuleItem({ net: 'USB_DP', netClass: 'HV', reference: 'U12', layer: 'F.Cu' });
    expect(conditionMatches("A.NetName == 'usb*'", a)).toBe(true);
    expect(conditionMatches("A.NetName == 'USB_?P'", a)).toBe(true);
    expect(conditionMatches("A.NetName != 'USB*'", a)).toBe(false);
    expect(conditionMatches("A.Type == '*'", a)).toBe(true);
    // Regex metacharacters in the pattern stay literal (layer dot).
    expect(conditionMatches("A.Layer == 'F.Cu'", a)).toBe(true);
    expect(conditionMatches("A.Layer == 'F0Cu'", a)).toBe(false);
    expect(conditionMatches("A.hasNetclass('hv')", a)).toBe(true);
    expect(conditionMatches("A.memberOfFootprint('U1*')", a)).toBe(true);
    expect(conditionMatches("A.memberOfFootprint('U2')", a)).toBe(false);
    expect(compileCondition("A.insideArea('keepout')").errors).toEqual([]);
    expect(compileCondition("A.insideCourtyard('U1')").errors).toEqual([]);
  });

  test('DRC enforces a rule gated on A.Net != B.Net and a wildcard net name', () => {
    const board = emptyBoard();
    const dp = netIdFor(board, 'USB_DP');
    const dm = netIdFor(board, 'USB_DM');
    board.tracks.push(
      { uuid: 'd1', start: [10, 10], end: [30, 10], width: 0.25, layer: 'F.Cu', netId: dp },
      { uuid: 'd2', start: [10, 10.6], end: [30, 10.6], width: 0.25, layer: 'F.Cu', netId: dm },
    );
    const setup = defaultBoardDesignSetup();
    setup.customRules = `(version 1)
(rule "diff net gap" (condition "A.Net != B.Net") (constraint clearance (min 1mm)))
(rule "usb width" (condition "A.NetName == 'USB*'") (constraint track_width (min 0.5mm)))
`;
    const messages = runDrcFull(board, setup)
      .map((marker) => marker.message)
      .join('\n');
    expect(messages).toContain('diff net gap');
    expect(messages).toContain('usb width');
    // Same-net pair: the A.Net != B.Net clearance rule must not fire.
    const same = emptyBoard();
    const gnd = netIdFor(same, 'GND');
    same.tracks.push(
      { uuid: 's1', start: [10, 10], end: [30, 10], width: 0.25, layer: 'F.Cu', netId: gnd },
      { uuid: 's2', start: [10, 10.6], end: [30, 10.6], width: 0.25, layer: 'F.Cu', netId: gnd },
    );
    const sameMessages = runDrcFull(same, setup)
      .map((marker) => marker.message)
      .join('\n');
    expect(sameMessages).not.toContain('diff net gap');
    expect(sameMessages).not.toContain('usb width');
  });
});

describe('kicad custom rules: track angle + segment length', () => {
  const Geometry = `(version 1)
(rule "no sharp bends"
  (condition "A.Type == 'track'")
  (constraint track_angle (min 135)))
(rule "segment bounds"
  (condition "A.Net == 'SIG'")
  (constraint track_segment_length (min 5mm) (max 25mm)))
`;

  test('angle parses as bare degrees, deg suffix normalises, round-trips', () => {
    const parsed = parseCustomRules(Geometry);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rules[0]?.constraints[0]).toEqual({ kind: 'track_angle', min: 135 });
    expect(parsed.rules[1]?.constraints[0]).toEqual({
      kind: 'track_segment_length',
      min: 5,
      max: 25,
    });
    const text = serializeCustomRules(parsed.rules);
    expect(text).toContain('(constraint track_angle (min 135))');
    expect(text).toContain('(constraint track_segment_length (min 5mm) (max 25mm))');
    expect(parseCustomRules(text).errors).toEqual([]);
    const deg = parseCustomRules(
      `(version 1)\n(rule "d" (condition "A.Type == 'track'") (constraint track_angle (min 90deg) (max 180)))`,
    );
    expect(deg.errors).toEqual([]);
    expect(deg.rules[0]?.constraints[0]).toEqual({ kind: 'track_angle', min: 90, max: 180 });
    const bad = parseCustomRules(
      `(version 1)\n(rule "b" (condition "A.Type == 'track'") (constraint track_angle (min 270)) (constraint track_segment_length (opt 10mm)))`,
    );
    const messages = bad.errors.map((error) => error.message).join('\n');
    expect(messages).toContain('bare degrees 0–180');
    expect(messages).toContain('track_segment_length takes (min …)/(max …) only');
  });

  test('DRC flags right-angle bend and out-of-bounds segments only', () => {
    const board = emptyBoard();
    const sig = netIdFor(board, 'SIG');
    board.tracks.push(
      // 20mm into a 90° bend at (30,10), then 10mm down.
      { uuid: 's1', start: [10, 10], end: [30, 10], width: 0.25, layer: 'F.Cu', netId: sig },
      { uuid: 's2', start: [30, 10], end: [30, 20], width: 0.25, layer: 'F.Cu', netId: sig },
      // 135° bend at (50,10): 20mm in, diagonal out — compliant.
      { uuid: 's3', start: [30, 30], end: [50, 30], width: 0.25, layer: 'F.Cu', netId: sig },
      { uuid: 's4', start: [50, 30], end: [60, 40], width: 0.25, layer: 'F.Cu', netId: sig },
      // 2mm stub (below min) and 40mm run (above max), unconnected ends.
      { uuid: 's5', start: [10, 50], end: [12, 50], width: 0.25, layer: 'F.Cu', netId: sig },
      { uuid: 's6', start: [10, 60], end: [50, 60], width: 0.25, layer: 'F.Cu', netId: sig },
    );
    const setup = defaultBoardDesignSetup();
    setup.customRules = Geometry;
    const custom = runDrcFull(board, setup).filter((marker) => marker.rule === 'custom_rule');
    expect(custom.map((marker) => marker.message).sort()).toEqual([
      'Custom rule "no sharp bends": track angle 90.0° outside 135–180° (SIG on F.Cu)',
      'Custom rule "segment bounds": track segment length 2.000mm outside 5–25mm (SIG on F.Cu)',
      'Custom rule "segment bounds": track segment length 40.000mm outside 5–25mm (SIG on F.Cu)',
    ]);
    const angle = custom.find((marker) => marker.message.includes('track angle'));
    expect([angle?.x, angle?.y]).toEqual([30, 10]);
  });
});
