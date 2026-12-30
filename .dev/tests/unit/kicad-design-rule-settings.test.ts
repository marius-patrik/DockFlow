import { describe, expect, test } from 'bun:test';
import { emptyBoard, netIdFor } from '../../../packages/client/src/lib/kicad/board';
import type { BoardDesignSetup } from '../../../packages/client/src/lib/kicad/board-setup';
import { defaultBoardDesignSetup } from '../../../packages/client/src/lib/kicad/default-board-design-setup';
import { defaultDesignRuleSettings } from '../../../packages/client/src/lib/kicad/default-design-rule-settings';
import { defaultNetClass } from '../../../packages/client/src/lib/kicad/default-net-class';
import { FALLBACK_DELAY_PS_PER_MM } from '../../../packages/client/src/lib/kicad/design-rule-settings';
import { designRuleSettingsReport } from '../../../packages/client/src/lib/kicad/design-rule-settings-report';
import { netDelayPs } from '../../../packages/client/src/lib/kicad/net-delay-ps';
import { normalizeDesignRuleSettings } from '../../../packages/client/src/lib/kicad/normalize-design-rule-settings';
import { resolveNetDisplay } from '../../../packages/client/src/lib/kicad/resolve-net-display';
import { resolveTeardropSettings } from '../../../packages/client/src/lib/kicad/resolve-teardrop-settings';
import { resolveViaProtection } from '../../../packages/client/src/lib/kicad/resolve-via-protection';
import { teardropPlan } from '../../../packages/client/src/lib/kicad/teardrop-plan';
import { validateDesignRuleSettings } from '../../../packages/client/src/lib/kicad/validate-design-rule-settings';

function setupWith(): BoardDesignSetup {
  const setup = defaultBoardDesignSetup();
  setup.netClasses = [
    defaultNetClass(),
    {
      ...defaultNetClass('HV'),
      colour: '#FF8800',
      visible: false,
      patterns: ['HV_*'],
      priority: 10,
    },
    { ...defaultNetClass('Fast'), patterns: ['CLK*'], priority: 5 },
  ];
  const settings = defaultDesignRuleSettings();
  settings.teardrops.enabled = true;
  settings.teardrops.perNetClass = { HV: { enabled: false }, Fast: { lengthRatio: 2 } };
  settings.teardrops.perPad = { 'U1.1': false, 'R1.1': true };
  settings.tuningProfiles = [
    {
      name: 'HS',
      netClasses: ['Fast'],
      defaultDelayPsPerMm: 7,
      layerDelayPsPerMm: { 'F.Cu': 5.5 },
    },
  ];
  settings.viaProtection.perNetClass = { HV: { front: { filling: true, tenting: false } } };
  setup.designRules = settings;
  return setup;
}

function boardWith() {
  const board = emptyBoard();
  const hv = netIdFor(board, 'HV_BUS');
  const clk = netIdFor(board, 'CLK1');
  board.footprints.push(
    {
      uuid: 'fp-u1',
      libId: 'Device:R',
      reference: 'U1',
      value: 'IC',
      x: 10,
      y: 10,
      angle: 0,
      layer: 'F.Cu',
      courtyardWidth: 4,
      courtyardHeight: 4,
      pads: [
        {
          number: '1',
          type: 'smd',
          shape: 'rect',
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          layers: ['F.Cu'],
          netId: clk,
        },
      ],
    },
    {
      uuid: 'fp-r1',
      libId: 'Device:R',
      reference: 'R1',
      value: '10k',
      x: 30,
      y: 10,
      angle: 0,
      layer: 'F.Cu',
      courtyardWidth: 3,
      courtyardHeight: 2,
      pads: [
        {
          number: '1',
          type: 'smd',
          shape: 'rect',
          x: 0,
          y: 0,
          width: 0.8,
          height: 0.8,
          layers: ['F.Cu'],
          netId: hv,
        },
      ],
    },
  );
  board.tracks.push(
    { uuid: 't1', start: [10, 10], end: [20, 10], width: 0.2, layer: 'F.Cu', netId: clk },
    { uuid: 't2', start: [20, 10], end: [20, 20], width: 0.2, layer: 'B.Cu', netId: clk },
    { uuid: 't3', start: [30, 10], end: [36, 10], width: 0.5, layer: 'F.Cu', netId: hv },
  );
  board.vias.push({
    uuid: 'via-1',
    x: 20,
    y: 10,
    size: 0.6,
    drill: 0.3,
    layers: ['F.Cu', 'B.Cu'],
    netId: clk,
  });
  return board;
}

describe('kicad design-rule settings (slice 36)', () => {
  test('normalisation is junk-tolerant and clamps', () => {
    expect(normalizeDesignRuleSettings(undefined)).toEqual(defaultDesignRuleSettings());
    expect(normalizeDesignRuleSettings('junk')).toEqual(defaultDesignRuleSettings());
    const normalized = normalizeDesignRuleSettings({
      teardrops: {
        enabled: true,
        lengthRatio: 99,
        widthRatio: -1,
        perPad: { 'U1.1': false, bad: 'yes' },
        perNetClass: { HV: { enabled: false, lengthRatio: 'x' } },
      },
      tuningProfiles: [
        {
          name: 'A',
          netClasses: ['Fast', 3],
          defaultDelayPsPerMm: 0,
          layerDelayPsPerMm: { 'F.Cu': 6 },
        },
        { name: '' },
        'junk',
      ],
      viaProtection: {
        front: { tenting: false },
        perNetClass: { HV: { back: { plugging: true } } },
      },
      extra: true,
    });
    expect(normalized.teardrops.lengthRatio).toBe(10);
    expect(normalized.teardrops.widthRatio).toBe(0.1);
    expect(normalized.teardrops.perPad).toEqual({ 'U1.1': false });
    expect(normalized.teardrops.perNetClass.HV).toEqual({ enabled: false });
    expect(normalized.tuningProfiles).toHaveLength(1);
    expect(normalized.tuningProfiles[0]?.netClasses).toEqual(['Fast']);
    expect(normalized.tuningProfiles[0]?.defaultDelayPsPerMm).toBe(0.1);
    expect(normalized.viaProtection.front.tenting).toBe(false);
    expect(normalized.viaProtection.back.tenting).toBe(true);
    expect(normalized.viaProtection.perNetClass.HV?.back?.plugging).toBe(true);
  });

  test('net display: colour + visibility from the resolved class', () => {
    const setup = setupWith();
    expect(resolveNetDisplay(setup, 'HV_BUS')).toEqual({
      netClass: 'HV',
      colour: '#ff8800',
      visible: false,
    });
    expect(resolveNetDisplay(setup, 'GND')).toEqual({
      netClass: 'Default',
      colour: null,
      visible: true,
    });
  });

  test('teardrop precedence: pad > net class > global', () => {
    const setup = setupWith();
    expect(resolveTeardropSettings(setup, 'CLK1').decidedBy).toBe('net-class');
    expect(resolveTeardropSettings(setup, 'CLK1').lengthRatio).toBe(2);
    expect(resolveTeardropSettings(setup, 'HV_BUS').enabled).toBe(false);
    const padOff = resolveTeardropSettings(setup, 'CLK1', { pad: 'U1.1' });
    expect(padOff.enabled).toBe(false);
    expect(padOff.decidedBy).toBe('pad');
    const padOn = resolveTeardropSettings(setup, 'HV_BUS', { pad: 'R1.1' });
    expect(padOn.enabled).toBe(true);
    expect(resolveTeardropSettings(setup, 'GND').decidedBy).toBe('global');
  });

  test('teardrop plan: connected pads/vias only, overrides honoured', () => {
    const setup = setupWith();
    const plan = teardropPlan(boardWith(), setup);
    // U1.1 per-pad off; R1.1 per-pad on despite HV class off; via-1 on.
    expect(plan.map((item) => item.label).sort()).toEqual(['R1.1', 'via-1']);
    const via = plan.find((item) => item.kind === 'via');
    expect(via?.net).toBe('CLK1');
    expect(via?.lengthMm).toBeCloseTo(0.6); // lengthRatio 2 × radius 0.3, capped 1.0
    expect(via?.polygon.length).toBe(10);
    const off = setupWith();
    if (off.designRules) off.designRules.teardrops.enabled = false;
    if (off.designRules) off.designRules.teardrops.perPad = {};
    if (off.designRules) off.designRules.teardrops.perNetClass = {};
    expect(teardropPlan(boardWith(), off)).toEqual([]);
  });

  test('tuning delay: per-layer profile maths + stated fallback', () => {
    const setup = setupWith();
    const board = boardWith();
    const clk = netDelayPs(board, setup, 'CLK1');
    expect(clk.profile).toBe('HS');
    expect(clk.fallback).toBe(false);
    expect(clk.lengthMm).toBeCloseTo(20);
    // 10mm F.Cu at 5.5ps/mm + 10mm B.Cu at profile default 7ps/mm.
    expect(clk.delayPs).toBeCloseTo(55 + 70);
    const hv = netDelayPs(board, setup, 'HV_BUS');
    expect(hv.fallback).toBe(true);
    expect(hv.delayPs).toBeCloseTo(6 * FALLBACK_DELAY_PS_PER_MM);
    expect(netDelayPs(board, setup, 'NOPE').delayPs).toBe(0);
  });

  test('via protection merges per-class overrides field-wise', () => {
    const setup = setupWith();
    const hv = resolveViaProtection(setup, 'HV_BUS');
    expect(hv.decidedBy).toBe('net-class');
    expect(hv.front.filling).toBe(true);
    expect(hv.front.tenting).toBe(false);
    expect(hv.back.tenting).toBe(true);
    expect(resolveViaProtection(setup, 'GND').decidedBy).toBe('global');
  });

  test('validation + report', () => {
    const setup = setupWith();
    expect(validateDesignRuleSettings(setup)).toEqual([]);
    const broken = setupWith();
    if (broken.designRules) {
      broken.designRules.teardrops.perNetClass.Nope = { enabled: true };
      broken.designRules.tuningProfiles.push({
        name: 'HS',
        netClasses: ['Ghost'],
        defaultDelayPsPerMm: 6,
        layerDelayPsPerMm: {},
      });
    }
    const problems = validateDesignRuleSettings(broken).join('\n');
    expect(problems).toContain('unknown net class Nope');
    expect(problems).toContain('Duplicate tuning profile HS');
    expect(problems).toContain('unknown net class Ghost');
    const report = designRuleSettingsReport(boardWith(), setup);
    expect(report.teardropCounts).toEqual({ pads: 1, vias: 1 });
    expect(report.hiddenNetClasses).toEqual(['HV']);
    expect(report.viaProtectionCounts.front).toBe(1);
    expect(report.delays.find((entry) => entry.net === 'CLK1')?.delayPs).toBeCloseTo(125);
  });
});
