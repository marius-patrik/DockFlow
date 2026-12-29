import { describe, expect, test } from 'bun:test';
import {
  emptySchematic,
  newUuid,
  type Schematic,
} from '../../../packages/client/src/lib/kicad/schematic';
import {
  acMagnitudePhase,
  analysisDirective,
  buildSpiceNetlist,
  cursorValue,
  diagnoseNgspiceLog,
  fftSpectrum,
  formatSpiceValue,
  measureTrace,
  monteCarloPlan,
  operatingPointVoltages,
  parameterSweep,
  parseDirective,
  parseNgspiceRaw,
  parseSetup,
  parseSpiceValue,
  searchSpiceModels,
  serializeSetup,
  validateSpiceText,
  waveformCsv,
} from '../../../packages/client/src/lib/kicad/spice';

/** V1 5V → R1 10k → node OUT → R2 10k → GND, C1 across R2. */
function dividerSchematic(): Schematic {
  const schematic = emptySchematic();
  const symbol = (libId: string, reference: string, value: string, x: number, y: number) => ({
    uuid: newUuid(),
    libId,
    reference,
    value,
    footprint: '',
    x,
    y,
    angle: 0,
  });
  // Pins: R/C pin1 at y-3.81 (sheet), pin2 at y+3.81. V uses Device:R
  // geometry stand-in via a V reference on the resistor symbol shape.
  schematic.symbols = [
    symbol('Device:R', 'V1', '5', 0, 10),
    symbol('Device:R', 'R1', '10k', 20, 10),
    symbol('Device:R', 'R2', '10k', 20, 30),
    symbol('power:GND', '#PWR1', 'GND', 0, 23.81),
    symbol('power:GND', '#PWR2', 'GND', 20, 43.81),
  ];
  const wire = (points: Array<[number, number]>) => ({ uuid: newUuid(), points });
  schematic.wires = [
    wire([
      [0, 6.19],
      [20, 6.19],
    ]),
    wire([
      [20, 13.81],
      [20, 26.19],
    ]),
    wire([
      [0, 13.81],
      [0, 23.81],
    ]),
    wire([
      [20, 33.81],
      [20, 43.81],
    ]),
  ];
  schematic.labels = [
    { uuid: newUuid(), text: 'OUT', x: 20, y: 20, kind: 'label' },
    { uuid: newUuid(), text: 'IN', x: 0, y: 6.19, kind: 'label' },
  ];
  return schematic;
}

describe('spice values', () => {
  test('parse engineering suffixes', () => {
    expect(parseSpiceValue('10k')).toBe(10_000);
    expect(parseSpiceValue('4.7u')).toBeCloseTo(4.7e-6);
    expect(parseSpiceValue('100nF')).toBeCloseTo(1e-7);
    expect(parseSpiceValue('1meg')).toBe(1e6);
    expect(parseSpiceValue('5V')).toBe(5);
    expect(parseSpiceValue('2.2m')).toBeCloseTo(2.2e-3);
    expect(parseSpiceValue('SIN(0 1 1k)')).toBeNull();
  });
  test('format round-trips', () => {
    expect(formatSpiceValue(10_000)).toBe('10k');
    expect(parseSpiceValue(formatSpiceValue(4.7e-6))).toBeCloseTo(4.7e-6);
  });
});

describe('netlist generation', () => {
  test('divider netlist with ground, source, analysis', () => {
    const result = buildSpiceNetlist(dividerSchematic(), { analysis: { kind: 'op' } });
    expect(result.netlist).toContain('V1 IN 0 DC 5');
    expect(result.netlist).toContain('R1 IN OUT 10k');
    expect(result.netlist).toContain('R2 OUT 0 10k');
    expect(result.netlist).toContain('.op');
    expect(result.nodes.OUT).toBe('OUT');
  });
  test('AC analysis adds AC 1 to voltage sources; probes saved', () => {
    const result = buildSpiceNetlist(dividerSchematic(), {
      analysis: { kind: 'ac', sweep: 'dec', points: 10, startFreq: 10, stopFreq: 100_000 },
      probes: [
        { kind: 'voltage', net: 'OUT' },
        { kind: 'current', reference: 'V1' },
      ],
    });
    expect(result.netlist).toContain('AC 1');
    expect(result.netlist).toContain('.ac dec 10 10 100k');
    expect(result.netlist).toContain('.save v(OUT) i(v1)');
  });
  test('tuner value override + model assignment', () => {
    const result = buildSpiceNetlist(dividerSchematic(), {
      models: [{ reference: 'R2', value: '30k' }],
    });
    expect(result.netlist).toContain('R2 OUT 0 30k');
  });
  test('forbidden control/shell text rejected', () => {
    expect(validateSpiceText('.control\nshell rm -rf /\n.endc').length).toBeGreaterThan(0);
    expect(validateSpiceText('.model D1 D(IS=1e-14)')).toEqual([]);
    const result = buildSpiceNetlist(dividerSchematic(), {
      directives: ['.control', '.tran 1u 1m'],
    });
    expect(result.netlist.split('\n').filter((l) => l.startsWith('.'))).toEqual([
      '.tran 1u 1m',
      '.op',
      '.end',
    ]);
    expect(result.netlist).toContain('.tran 1u 1m');
  });
  test('directive parsing from schematic text', () => {
    expect(parseDirective('.tran 1u 10m')).toEqual({
      kind: 'tran',
      step: 1e-6,
      stop: 0.01,
      start: 0,
      uic: false,
    });
    expect(parseDirective('.ac dec 10 1 1meg')?.kind).toBe('ac');
    expect(analysisDirective({ kind: 'dc', source: 'V1', start: 0, stop: 5, step: 0.1 })).toBe(
      '.dc V1 0 5 100m',
    );
  });
});

describe('raw parsing + waveform maths', () => {
  const raw = [
    'Title: test',
    'Plotname: AC Analysis',
    'Flags: complex',
    'No. Variables: 3',
    'No. Points: 2',
    'Variables:',
    '\t0\tfrequency\tfrequency',
    '\t1\tv(out)\tvoltage',
    '\t2\ti(v1)\tcurrent',
    'Values:',
    ' 0\t1.000000e+03,0.000000e+00',
    '\t5.000000e-01,-5.000000e-01',
    '\t1.000000e-03,0.000000e+00',
    '',
    ' 1\t1.000000e+04,0.000000e+00',
    '\t9.950371e-02,-9.900990e-01',
    '\t2.000000e-03,0.000000e+00',
  ].join('\n');
  test('complex AC raw', () => {
    const result = parseNgspiceRaw(raw);
    expect(result.sweep.values).toEqual([1000, 10_000]);
    const out = result.traces[0] as (typeof result.traces)[number];
    const { magnitudeDb, phaseDeg } = acMagnitudePhase(out);
    expect(magnitudeDb[0]).toBeCloseTo(-3.01, 1);
    expect(phaseDeg[0]).toBeCloseTo(-45, 0);
    expect(waveformCsv(result)).toContain('frequency,v(out),i(v1)');
  });
  test('operating point voltages', () => {
    const result = parseNgspiceRaw(
      'Plotname: Operating Point\nFlags: real\nVariables:\n\t0\tv(out)\tvoltage\nValues:\n 0\t2.500000e+00\n',
    );
    expect(operatingPointVoltages(result).out).toBe(2.5);
  });
  test('measurements + cursor', () => {
    const values = [0, 1, 0, -1, 0];
    const measured = measureTrace(values);
    expect(measured.peakToPeak).toBe(2);
    expect(measured.rms).toBeCloseTo(Math.sqrt(0.4));
    expect(cursorValue([0, 1, 2], [0, 10, 20], 1.5)).toBe(15);
  });
  test('FFT finds the tone', () => {
    const sweep: number[] = [];
    const values: number[] = [];
    for (let i = 0; i < 1024; i++) {
      sweep.push(i / 10_000);
      values.push(Math.sin(2 * Math.PI * 1000 * (i / 10_000)));
    }
    const spectrum = fftSpectrum(sweep, values);
    const peak = spectrum.reduce((best, bin) => (bin.magnitudeDb > best.magnitudeDb ? bin : best));
    expect(peak.frequency).toBeGreaterThan(950);
    expect(peak.frequency).toBeLessThan(1050);
    expect(peak.magnitudeDb).toBeGreaterThan(-3);
  });
});

describe('sweeps, monte carlo, diagnostics, setups', () => {
  test('parameter sweep + seeded monte carlo reproducible', () => {
    expect(parameterSweep('R1', ['1k', '10k']).runs).toEqual([{ R1: '1k' }, { R1: '10k' }]);
    const plan = monteCarloPlan([{ reference: 'R1', nominal: '10k', tolerancePercent: 5 }], 20);
    const again = monteCarloPlan([{ reference: 'R1', nominal: '10k', tolerancePercent: 5 }], 20);
    expect(plan.runs).toEqual(again.runs);
    for (const run of plan.runs) {
      const value = parseSpiceValue(run.R1 as string) as number;
      expect(value).toBeGreaterThan(8000);
      expect(value).toBeLessThan(12_000);
    }
  });
  test('convergence diagnostics suggest options', () => {
    const found = diagnoseNgspiceLog('Gmin stepping failed\nsingular matrix: check node out');
    expect(found.length).toBe(2);
    expect(found[0]?.suggestion).toContain('convergence');
  });
  test('setup serialize/parse + model search', () => {
    const setup = parseSetup(
      serializeSetup({
        name: 'RC',
        analysis: { kind: 'tran', step: 1e-6, stop: 0.01 },
        models: [],
        probes: [{ kind: 'voltage', net: 'OUT' }],
        optionsPreset: 'accurate',
        directives: [],
      }),
    );
    expect(setup.name).toBe('RC');
    expect(searchSpiceModels('opamp')[0]?.name).toBe('OPAMP_IDEAL');
  });
});
