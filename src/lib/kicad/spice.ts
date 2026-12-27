/**
 * SPICE simulation engine (slice 14, parity §7): simulation models,
 * netlist generation from the schematic connectivity compiler, analysis
 * directives, ngspice ASCII raw parsing, waveform measurements + FFT,
 * parameter-sweep / Monte Carlo planning, and convergence diagnostics.
 * Pure logic — the server runner lives in `src/server/kicad-spice.ts`
 * and executes the approved ngspice binary (plan §7).
 */
import { compileNets, placedPins, type Schematic } from './schematic';

// ---------------------------------------------------------------- values

const SUFFIXES: Array<[RegExp, number]> = [
  [/^meg/i, 1e6],
  [/^mil/i, 25.4e-6],
  [/^t/i, 1e12],
  [/^g/i, 1e9],
  [/^k/i, 1e3],
  [/^m/i, 1e-3],
  [/^u|^µ/i, 1e-6],
  [/^n/i, 1e-9],
  [/^p/i, 1e-12],
  [/^f/i, 1e-15],
];

/** Parse a SPICE/engineering value: `10k`, `4.7u`, `100nF`, `5V`, `1meg`. */
export function parseSpiceValue(text: string): number | null {
  const match = text
    .trim()
    .replace(',', '.')
    .match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-zµΩ]*)$/i);
  if (!match) return null;
  const base = Number(match[1]);
  const suffix = (match[2] ?? '').replace(/^(ohm|ohms|Ω|f|h|v|a|s|hz)$/i, '');
  if (!suffix) return base;
  for (const [pattern, factor] of SUFFIXES) {
    if (pattern.test(suffix)) return base * factor;
  }
  return base;
}

export function formatSpiceValue(value: number): string {
  if (value === 0) return '0';
  const units: Array<[number, string]> = [
    [1e12, 'T'],
    [1e9, 'G'],
    [1e6, 'Meg'],
    [1e3, 'k'],
    [1, ''],
    [1e-3, 'm'],
    [1e-6, 'u'],
    [1e-9, 'n'],
    [1e-12, 'p'],
    [1e-15, 'f'],
  ];
  const abs = Math.abs(value);
  for (const [factor, suffix] of units) {
    if (abs >= factor * 0.9995) {
      const scaled = value / factor;
      return `${Number(scaled.toPrecision(6))}${suffix}`;
    }
  }
  return value.toExponential(3);
}

// ---------------------------------------------------------------- models

export interface SimModelEntry {
  name: string;
  kind: 'diode' | 'bjt' | 'mosfet' | 'subcircuit' | 'source' | 'switch';
  description: string;
  /** `.model` / `.subckt` text included in the netlist when used. */
  definition: string;
  datasheet: string;
}

export const BUILTIN_SPICE_MODELS: SimModelEntry[] = [
  {
    name: 'D1N4148',
    kind: 'diode',
    description: '1N4148 small-signal diode',
    definition: '.model D1N4148 D(IS=2.52n RS=0.568 N=1.752 TT=20n CJO=4p BV=100 IBV=100u)',
    datasheet: 'https://www.onsemi.com/products/discrete-power-modules/rectifiers-diodes/1n4148',
  },
  {
    name: 'LED_RED',
    kind: 'diode',
    description: 'Red LED, Vf ≈ 1.9 V at 10 mA',
    definition: '.model LED_RED D(IS=1e-18 N=1.8 RS=4 BV=5 IBV=10u)',
    datasheet: 'https://en.wikipedia.org/wiki/Light-emitting_diode',
  },
  {
    name: 'DZ5V1',
    kind: 'diode',
    description: '5.1 V zener diode',
    definition: '.model DZ5V1 D(IS=1e-14 N=1.2 RS=2 BV=5.1 IBV=5m)',
    datasheet: 'https://en.wikipedia.org/wiki/Zener_diode',
  },
  {
    name: 'Q2N2222',
    kind: 'bjt',
    description: '2N2222 NPN transistor',
    definition:
      '.model Q2N2222 NPN(IS=14.34f XTI=3 EG=1.11 VAF=74.03 BF=255.9 NE=1.307 ISE=14.34f IKF=0.2847 XTB=1.5 BR=6.092 NC=2 ISC=0 IKR=0 RC=1 CJC=7.306p MJC=0.3416 VJC=0.75 FC=0.5 CJE=22.01p MJE=0.377 VJE=0.75 TR=46.91n TF=411.1p ITF=0.6 VTF=1.7 XTF=3 RB=10)',
    datasheet: 'https://www.onsemi.com/products/discrete-power-modules/transistors-bjt/2n2222',
  },
  {
    name: 'Q2N2907',
    kind: 'bjt',
    description: '2N2907 PNP transistor',
    definition:
      '.model Q2N2907 PNP(IS=650.6a XTI=3 EG=1.11 VAF=115.7 BF=231.7 NE=1.5 ISE=54.67f IKF=0.4369 XTB=1.5 BR=3.565 NC=2 ISC=0 IKR=0 RC=1 CJC=8.063p MJC=0.297 VJC=0.75 FC=0.5 CJE=19.82p MJE=0.3 VJE=0.75 TR=112.8n TF=603.7p ITF=0.4 VTF=4 XTF=2 RB=10)',
    datasheet: 'https://www.onsemi.com/products/discrete-power-modules/transistors-bjt/2n2907',
  },
  {
    name: 'NMOS_2N7000',
    kind: 'mosfet',
    description: '2N7000 N-channel MOSFET (level-1 fit)',
    definition:
      '.model NMOS_2N7000 NMOS(LEVEL=1 VTO=2.1 KP=0.09 LAMBDA=0.01 RD=1.5 RS=0.5 CGSO=100p CGDO=50p)',
    datasheet: 'https://www.onsemi.com/products/discrete-power-modules/mosfets/2n7000',
  },
  {
    name: 'PMOS_BS250',
    kind: 'mosfet',
    description: 'BS250 P-channel MOSFET (level-1 fit)',
    definition:
      '.model PMOS_BS250 PMOS(LEVEL=1 VTO=-2.0 KP=0.03 LAMBDA=0.02 RD=3 RS=1 CGSO=80p CGDO=40p)',
    datasheet: 'https://en.wikipedia.org/wiki/MOSFET',
  },
  {
    name: 'OPAMP_IDEAL',
    kind: 'subcircuit',
    description: 'Ideal op-amp: 100k gain, 1 MΩ input, 50 Ω output, rail clamp',
    definition: [
      '.subckt OPAMP_IDEAL inp inn out vcc vee',
      'Rin inp inn 1Meg',
      'Eout outi 0 inp inn 100k',
      'Rout outi out 50',
      'Dhi out vcc DCLAMP',
      'Dlo vee out DCLAMP',
      '.model DCLAMP D(IS=1e-12 RS=1)',
      '.ends OPAMP_IDEAL',
    ].join('\n'),
    datasheet: 'https://en.wikipedia.org/wiki/Operational_amplifier',
  },
  {
    name: 'SW_IDEAL',
    kind: 'switch',
    description: 'Voltage-controlled switch, 0.01 Ω on / 10 MΩ off',
    definition: '.model SW_IDEAL SW(RON=0.01 ROFF=10Meg VT=2.5 VH=0.1)',
    datasheet: 'https://ngspice.sourceforge.io/docs.html',
  },
];

export function searchSpiceModels(query: string): SimModelEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return BUILTIN_SPICE_MODELS;
  return BUILTIN_SPICE_MODELS.filter((model) =>
    `${model.name} ${model.kind} ${model.description}`.toLowerCase().includes(needle),
  );
}

/** Simulation symbols offered alongside the schematic library. */
export const SIMULATION_SYMBOLS = [
  { libId: 'Simulation_SPICE:VSIN', reference: 'V', description: 'Sine voltage source' },
  { libId: 'Simulation_SPICE:VPULSE', reference: 'V', description: 'Pulse voltage source' },
  { libId: 'Simulation_SPICE:VDC', reference: 'V', description: 'DC voltage source' },
  { libId: 'Simulation_SPICE:IDC', reference: 'I', description: 'DC current source' },
  { libId: 'Simulation_SPICE:IPULSE', reference: 'I', description: 'Pulse current source' },
  { libId: 'power:GND', reference: '#PWR', description: 'Ground (node 0)' },
  { libId: 'Simulation_SPICE:PROBE', reference: '#PRB', description: 'Voltage probe' },
] as const;

// ------------------------------------------------------------- analyses

export type SimAnalysis =
  | { kind: 'op' }
  | { kind: 'dc'; source: string; start: number; stop: number; step: number }
  | {
      kind: 'ac';
      sweep: 'dec' | 'oct' | 'lin';
      points: number;
      startFreq: number;
      stopFreq: number;
    }
  | {
      kind: 'tran';
      step: number;
      stop: number;
      start?: number | undefined;
      uic?: boolean | undefined;
    }
  | {
      kind: 'noise';
      output: string;
      source: string;
      sweep: 'dec' | 'oct' | 'lin';
      points: number;
      startFreq: number;
      stopFreq: number;
    }
  | { kind: 'tf'; output: string; source: string }
  | { kind: 'pz'; outPos: string; outNeg: string; inPos: string; inNeg: string }
  | {
      kind: 'disto';
      sweep: 'dec' | 'oct' | 'lin';
      points: number;
      startFreq: number;
      stopFreq: number;
    };

export type OptionsPreset = 'default' | 'convergence' | 'accurate' | 'fast';

export const OPTIONS_PRESETS: Record<OptionsPreset, string> = {
  default: '',
  convergence: '.options gmin=1e-10 abstol=1e-9 vntol=1e-5 itl1=500 itl4=100 method=gear',
  accurate: '.options abstol=1e-12 vntol=1e-7 reltol=1e-5 trtol=1',
  fast: '.options abstol=1e-8 vntol=1e-4 reltol=1e-2',
};

const num = (value: number) => formatSpiceValue(value);

export function analysisDirective(analysis: SimAnalysis): string {
  switch (analysis.kind) {
    case 'op':
      return '.op';
    case 'dc':
      return `.dc ${analysis.source} ${num(analysis.start)} ${num(analysis.stop)} ${num(analysis.step)}`;
    case 'ac':
      return `.ac ${analysis.sweep} ${analysis.points} ${num(analysis.startFreq)} ${num(analysis.stopFreq)}`;
    case 'tran':
      return `.tran ${num(analysis.step)} ${num(analysis.stop)} ${num(analysis.start ?? 0)}${analysis.uic ? ' uic' : ''}`;
    case 'noise':
      return `.noise v(${spiceNode(analysis.output)}) ${analysis.source} ${analysis.sweep} ${analysis.points} ${num(analysis.startFreq)} ${num(analysis.stopFreq)}`;
    case 'tf':
      return `.tf v(${spiceNode(analysis.output)}) ${analysis.source}`;
    case 'pz':
      return `.pz ${spiceNode(analysis.outPos)} ${spiceNode(analysis.outNeg)} ${spiceNode(analysis.inPos)} ${spiceNode(analysis.inNeg)} vol pz`;
    case 'disto':
      return `.disto ${analysis.sweep} ${analysis.points} ${num(analysis.startFreq)} ${num(analysis.stopFreq)}`;
  }
}

/** Parse a directive typed as schematic text, e.g. `.tran 1u 10m`. */
export function parseDirective(text: string): SimAnalysis | null {
  const parts = text.trim().toLowerCase().split(/\s+/);
  const head = parts[0];
  const value = (index: number) => parseSpiceValue(parts[index] ?? '') ?? Number.NaN;
  if (head === '.op') return { kind: 'op' };
  if (head === '.dc' && parts.length >= 5) {
    return {
      kind: 'dc',
      source: (parts[1] ?? '').toUpperCase(),
      start: value(2),
      stop: value(3),
      step: value(4),
    };
  }
  if ((head === '.ac' || head === '.disto') && parts.length >= 5) {
    const sweep = parts[1] === 'oct' || parts[1] === 'lin' ? parts[1] : 'dec';
    const base = { sweep, points: value(2), startFreq: value(3), stopFreq: value(4) } as const;
    return head === '.ac' ? { kind: 'ac', ...base } : { kind: 'disto', ...base };
  }
  if (head === '.tran' && parts.length >= 3) {
    return {
      kind: 'tran',
      step: value(1),
      stop: value(2),
      start: parts[3] && parts[3] !== 'uic' ? value(3) : 0,
      uic: parts.includes('uic'),
    };
  }
  if (head === '.tf' && parts.length >= 3) {
    return {
      kind: 'tf',
      output: (parts[1] ?? '').replace(/^v\(|\)$/g, ''),
      source: (parts[2] ?? '').toUpperCase(),
    };
  }
  return null;
}

// --------------------------------------------------------------- netlist

export interface SimModelAssignment {
  reference: string;
  /** Built-in model name, or a `.model`/`.subckt` name from libraryText. */
  modelName?: string | undefined;
  /** Extra model parameters appended to the device line. */
  params?: string | undefined;
  /** Pin order as indices into the symbol's placed pins. */
  pinMap?: number[] | undefined;
  /** User SPICE library text (`.model` / `.subckt` definitions only). */
  libraryText?: string | undefined;
  /** Value override (tuner sliders write here). */
  value?: string | undefined;
}

export interface SimProbe {
  kind: 'voltage' | 'current' | 'differential';
  net?: string | undefined;
  net2?: string | undefined;
  reference?: string | undefined;
}

export interface NetlistOptions {
  analysis?: SimAnalysis | undefined;
  models?: SimModelAssignment[] | undefined;
  probes?: SimProbe[] | undefined;
  optionsPreset?: OptionsPreset | undefined;
  /** Extra analysis directives typed by the user (validated). */
  directives?: string[] | undefined;
  /** Custom simulation command lines (validated analysis directives). */
  customCommand?: string | undefined;
  /** Auto-drive VCC/VDD/+5V style power nets with a DC source. */
  autoPower?: boolean | undefined;
  title?: string | undefined;
}

export interface NetlistResult {
  netlist: string;
  warnings: string[];
  /** Schematic net name → SPICE node name. */
  nodes: Record<string, string>;
  components: string[];
}

export function spiceNode(name: string): string {
  const trimmed = name.trim();
  if (/^(gnd|ground|0|earth)$/i.test(trimmed)) return '0';
  const cleaned = trimmed.replace(/[^A-Za-z0-9_]/g, '_').replace(/^(\d)/, 'n$1');
  return cleaned || '0';
}

const FORBIDDEN = [
  /^\s*\.(control|endc|shell|system|exec|include|lib|endl|save|plot|print|four|meas|measure)\b/i,
  /\b(shell|system|exec|source|cd|write|wrdata|gnuplot)\b/i,
];

/**
 * User-supplied SPICE text may define models/subcircuits and analysis
 * directives only. ngspice control blocks can run shell commands, so
 * they are rejected outright — the runner adds its own fixed block.
 */
export function validateSpiceText(text: string): string[] {
  const problems: string[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('*')) continue;
    if (FORBIDDEN.some((pattern) => pattern.test(trimmed))) {
      problems.push(`Forbidden SPICE line: ${trimmed.slice(0, 80)}`);
    }
  }
  return problems;
}

function powerNetVoltage(name: string): number | null {
  const upper = name.toUpperCase().replace(/\s/g, '');
  const match = upper.match(/^([+-]?)(\d+)(?:V(\d+))?V?$/);
  if (match && upper.includes('V')) {
    const volts = Number(match[2]) + (match[3] ? Number(match[3]) / 10 ** match[3].length : 0);
    return match[1] === '-' ? -volts : volts;
  }
  if (upper === 'VCC' || upper === '+VCC') return 5;
  if (upper === 'VDD' || upper === '+VDD') return 3.3;
  if (upper === 'VEE' || upper === '-VEE') return -5;
  if (upper === 'VSS') return 0;
  return null;
}

function defaultModelFor(libId: string, reference: string, value: string): string | null {
  if (libId.includes('LED') || (/^D/i.test(reference) && /led/i.test(value))) return 'LED_RED';
  if (/zener|5v1/i.test(value)) return 'DZ5V1';
  if (/^D/i.test(reference)) return 'D1N4148';
  if (/^Q/i.test(reference)) return /pnp|2907/i.test(`${libId} ${value}`) ? 'Q2N2907' : 'Q2N2222';
  if (/^M/i.test(reference))
    return /pmos|p-channel/i.test(`${libId} ${value}`) ? 'PMOS_BS250' : 'NMOS_2N7000';
  if (/opamp/i.test(libId) || /^U/i.test(reference)) return 'OPAMP_IDEAL';
  if (/SW_/i.test(libId)) return 'SW_IDEAL';
  return null;
}

/** Order placed pins the way SPICE expects for the device class. */
function orderedPins(
  reference: string,
  pins: Array<{ number: string; name: string }>,
  pinMap?: number[],
): number[] {
  if (pinMap && pinMap.length > 0)
    return pinMap.filter((index) => index >= 0 && index < pins.length);
  const byName = (names: string[]) =>
    names
      .map((name) => pins.findIndex((pin) => pin.name.toUpperCase() === name))
      .filter((index) => index >= 0);
  const letter = reference.charAt(0).toUpperCase();
  let preferred: number[] = [];
  if (letter === 'D') preferred = byName(['A', 'K']);
  else if (letter === 'Q') preferred = byName(['C', 'B', 'E']);
  else if (letter === 'M') preferred = byName(['D', 'G', 'S', 'B']);
  else if (letter === 'U' || letter === 'X') preferred = byName(['+', '-', 'OUT', 'V+', 'V-']);
  if (preferred.length >= 2 && preferred.length === pins.length) return preferred;
  if (preferred.length >= 2) {
    const rest = pins.map((_, index) => index).filter((index) => !preferred.includes(index));
    return [...preferred, ...rest];
  }
  return pins.map((_, index) => index);
}

function sourceLine(reference: string, nodes: string[], value: string, needsAc: boolean): string {
  const trimmed = value.trim();
  if (/\b(sin|pulse|pwl|exp|sffm|am|dc|ac)\b/i.test(trimmed)) {
    const safe = trimmed.replace(/[^A-Za-z0-9_.\s()+-]/g, '');
    return `${reference} ${nodes.join(' ')} ${safe}`;
  }
  const dc = parseSpiceValue(trimmed) ?? 0;
  return `${reference} ${nodes.join(' ')} DC ${num(dc)}${needsAc ? ' AC 1' : ''}`;
}

export function buildSpiceNetlist(
  schematic: Schematic,
  options: NetlistOptions = {},
): NetlistResult {
  const warnings: string[] = [];
  const nets = compileNets(schematic).filter((net) => net.pins.length > 0);
  const nodes: Record<string, string> = {};
  const usedNodes = new Set<string>(['0']);
  for (const net of nets) {
    let node = spiceNode(net.name);
    if (node !== '0') {
      let candidate = node;
      let suffix = 2;
      while (usedNodes.has(candidate)) candidate = `${node}_${suffix++}`;
      node = candidate;
      usedNodes.add(node);
    }
    nodes[net.name] = node;
  }
  const nodeForPin = (reference: string, pinNumber: string): string => {
    const net = nets.find((candidate) =>
      candidate.pins.some((pin) => pin.reference === reference && pin.pin === pinNumber),
    );
    return net ? (nodes[net.name] as string) : `NC_${reference}_${pinNumber}`;
  };

  const assignments = new Map((options.models ?? []).map((model) => [model.reference, model]));
  const analysis = options.analysis ?? { kind: 'op' as const };
  const needsAc = ['ac', 'noise', 'disto'].includes(analysis.kind);
  const lines: string[] = [`* ${options.title ?? 'Dockflow simulation'}`];
  const usedModels = new Set<string>();
  const libraryTexts: string[] = [];
  const components: string[] = [];

  for (const symbol of schematic.symbols) {
    if (symbol.reference.startsWith('#')) continue;
    const pins = placedPins(schematic, symbol);
    if (pins.length === 0) {
      warnings.push(`${symbol.reference} (${symbol.libId}) has no symbol definition; skipped`);
      continue;
    }
    const assignment = assignments.get(symbol.reference);
    const order = orderedPins(symbol.reference, pins, assignment?.pinMap);
    const deviceNodes = order.map((index) => {
      const pin = pins[index] as { number: string };
      return nodeForPin(symbol.reference, pin.number);
    });
    const value = assignment?.value ?? symbol.value;
    const letter = symbol.reference.charAt(0).toUpperCase();
    const modelName =
      assignment?.modelName ?? defaultModelFor(symbol.libId, symbol.reference, value);
    if (assignment?.libraryText) {
      const problems = validateSpiceText(assignment.libraryText);
      if (problems.length > 0) warnings.push(...problems);
      else libraryTexts.push(assignment.libraryText.trim());
    }
    const params = assignment?.params
      ? ` ${assignment.params.replace(/[^A-Za-z0-9_=.\s+-]/g, '')}`
      : '';
    components.push(symbol.reference);

    if (letter === 'R' || letter === 'C' || letter === 'L') {
      const parsed = parseSpiceValue(value);
      if (parsed === null)
        warnings.push(
          `${symbol.reference} value "${value}" is not numeric; using 1k/1u/1m default`,
        );
      const fallback = letter === 'R' ? 1000 : letter === 'C' ? 1e-6 : 1e-3;
      lines.push(
        `${symbol.reference} ${deviceNodes.slice(0, 2).join(' ')} ${num(parsed ?? fallback)}${params}`,
      );
    } else if (letter === 'V' || letter === 'I') {
      lines.push(
        sourceLine(symbol.reference, deviceNodes.slice(0, 2), value, needsAc && letter === 'V'),
      );
    } else if (letter === 'D') {
      if (modelName) usedModels.add(modelName);
      lines.push(
        `${symbol.reference} ${deviceNodes.slice(0, 2).join(' ')} ${modelName ?? 'D1N4148'}${params}`,
      );
    } else if (letter === 'Q') {
      if (modelName) usedModels.add(modelName);
      lines.push(
        `${symbol.reference} ${deviceNodes.slice(0, 3).join(' ')} ${modelName ?? 'Q2N2222'}${params}`,
      );
    } else if (letter === 'M') {
      if (modelName) usedModels.add(modelName);
      const mosNodes =
        deviceNodes.length >= 4
          ? deviceNodes.slice(0, 4)
          : [...deviceNodes.slice(0, 3), deviceNodes[2] ?? '0'];
      lines.push(
        `${symbol.reference} ${mosNodes.join(' ')} ${modelName ?? 'NMOS_2N7000'}${params}`,
      );
    } else if (letter === 'U' || letter === 'X') {
      if (modelName) usedModels.add(modelName);
      const ref = symbol.reference.startsWith('X') ? symbol.reference : `X${symbol.reference}`;
      lines.push(`${ref} ${deviceNodes.join(' ')} ${modelName ?? 'OPAMP_IDEAL'}${params}`);
    } else if (/SW_/i.test(symbol.libId)) {
      usedModels.add('SW_IDEAL');
      lines.push(
        `S${symbol.reference} ${deviceNodes.slice(0, 2).join(' ')} ${deviceNodes[0]} 0 SW_IDEAL`,
      );
    } else {
      warnings.push(
        `${symbol.reference} (${symbol.libId}) has no simulation model; excluded from netlist`,
      );
      components.pop();
    }
  }

  if (options.autoPower !== false) {
    for (const net of nets) {
      const volts = powerNetVoltage(net.name);
      const node = nodes[net.name] as string;
      if (volts === null || node === '0') continue;
      const driven = lines.some((line) => new RegExp(`^V\\S+\\s+${node}\\s`).test(line));
      if (!driven) {
        lines.push(`V_PWR_${node} ${node} 0 DC ${num(volts)}`);
        warnings.push(`Power net ${net.name} auto-driven at ${volts} V (V_PWR_${node})`);
      }
    }
  }
  if (!Object.values(nodes).includes('0')) {
    warnings.push('No ground net (GND) in schematic; ngspice needs node 0');
  }

  for (const name of usedModels) {
    const entry = BUILTIN_SPICE_MODELS.find((model) => model.name === name);
    if (entry) lines.push(entry.definition);
  }
  lines.push(...libraryTexts);

  const preset = OPTIONS_PRESETS[options.optionsPreset ?? 'default'];
  if (preset) lines.push(preset);

  const extraDirectives = [
    ...(options.directives ?? []),
    ...(options.customCommand ? options.customCommand.split('\n') : []),
  ];
  for (const directive of extraDirectives) {
    const trimmed = directive.trim();
    if (!trimmed) continue;
    if (!/^\.(op|dc|ac|tran|noise|tf|pz|disto|options|ic|nodeset|temp|param)\b/i.test(trimmed)) {
      warnings.push(`Ignored unsupported directive: ${trimmed.slice(0, 80)}`);
      continue;
    }
    const problems = validateSpiceText(trimmed);
    if (problems.length > 0) warnings.push(...problems);
    else lines.push(trimmed);
  }

  const probeLines = (options.probes ?? []).map((probe) => {
    if (probe.kind === 'current') return `i(${(probe.reference ?? '').toLowerCase()})`;
    if (probe.kind === 'differential')
      return `v(${spiceNode(probe.net ?? '')},${spiceNode(probe.net2 ?? '')})`;
    return `v(${spiceNode(probe.net ?? '')})`;
  });
  if (probeLines.length > 0) lines.push(`.save ${probeLines.join(' ')}`);

  lines.push(analysisDirective(analysis), '.end');
  return { netlist: `${lines.join('\n')}\n`, warnings, nodes, components };
}

// ------------------------------------------------------------ raw output

export interface WaveformTrace {
  name: string;
  unit: string;
  values: number[];
  /** Imaginary part for AC traces. */
  imaginary?: number[];
}

export interface SimulationResult {
  plotName: string;
  /** Sweep variable (time / frequency / source value). */
  sweep: WaveformTrace;
  traces: WaveformTrace[];
}

/** Parse ngspice ASCII raw (`set filetype=ascii; write`). */
export function parseNgspiceRaw(text: string): SimulationResult {
  const lines = text.split('\n');
  let plotName = '';
  let complex = false;
  const variables: Array<{ name: string; unit: string }> = [];
  let inVariables = false;
  let inValues = false;
  const rows: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> = [];
  for (const line of lines) {
    if (line.startsWith('Plotname:')) plotName = line.slice(9).trim();
    else if (line.startsWith('Flags:')) complex = line.includes('complex');
    else if (line.startsWith('Variables:')) inVariables = true;
    else if (line.startsWith('Values:')) {
      inVariables = false;
      inValues = true;
    } else if (inVariables) {
      const match = line.match(/^\s*\d+\s+(\S+)\s+(\S+)/);
      if (match) variables.push({ name: match[1] as string, unit: match[2] as string });
    } else if (inValues) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const indexed = trimmed.match(/^\d+\s+(.+)$/);
      const payload = indexed ? (indexed[1] as string) : trimmed;
      if (indexed && current.length > 0) {
        rows.push(current);
        current = [];
      }
      const [real, imag] = payload.split(',').map((part) => Number(part));
      current.push([real ?? 0, complex ? (imag ?? 0) : 0]);
    }
  }
  if (current.length > 0) rows.push(current);
  const traces: WaveformTrace[] = variables.map((variable, index) => ({
    name: variable.name,
    unit: variable.unit,
    values: rows.map((row) => row[index]?.[0] ?? 0),
    ...(complex ? { imaginary: rows.map((row) => row[index]?.[1] ?? 0) } : {}),
  }));
  const [sweep, ...rest] = traces;
  return {
    plotName,
    sweep: sweep ?? { name: 'index', unit: '', values: rows.map((_, i) => i) },
    traces: rest,
  };
}

/** Operating-point node voltages for schematic annotation. */
export function operatingPointVoltages(result: SimulationResult): Record<string, number> {
  const voltages: Record<string, number> = {};
  for (const trace of [result.sweep, ...result.traces]) {
    const match = trace.name.match(/^v\((.+)\)$/i);
    if (match) voltages[match[1] as string] = trace.values[0] ?? 0;
  }
  return voltages;
}

// ------------------------------------------------------------ waveforms

export interface TraceMeasurements {
  min: number;
  max: number;
  peakToPeak: number;
  average: number;
  rms: number;
  final: number;
}

export function measureTrace(values: number[]): TraceMeasurements {
  if (values.length === 0) return { min: 0, max: 0, peakToPeak: 0, average: 0, rms: 0, final: 0 };
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  let squares = 0;
  for (const value of values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
    sum += value;
    squares += value * value;
  }
  return {
    min,
    max,
    peakToPeak: max - min,
    average: sum / values.length,
    rms: Math.sqrt(squares / values.length),
    final: values[values.length - 1] as number,
  };
}

/** Interpolated value at a cursor position on the sweep axis. */
export function cursorValue(sweep: number[], values: number[], at: number): number {
  if (sweep.length === 0) return 0;
  if (at <= (sweep[0] as number)) return values[0] ?? 0;
  for (let i = 1; i < sweep.length; i++) {
    if (at <= (sweep[i] as number)) {
      const span = (sweep[i] as number) - (sweep[i - 1] as number);
      const fraction = span === 0 ? 0 : (at - (sweep[i - 1] as number)) / span;
      return (values[i - 1] ?? 0) + fraction * ((values[i] ?? 0) - (values[i - 1] ?? 0));
    }
  }
  return values[values.length - 1] ?? 0;
}

/** Magnitude (dB) + phase (deg) series for an AC trace. */
export function acMagnitudePhase(trace: WaveformTrace): {
  magnitudeDb: number[];
  phaseDeg: number[];
} {
  const magnitudeDb: number[] = [];
  const phaseDeg: number[] = [];
  trace.values.forEach((real, index) => {
    const imag = trace.imaginary?.[index] ?? 0;
    magnitudeDb.push(20 * Math.log10(Math.max(Math.hypot(real, imag), 1e-15)));
    phaseDeg.push((Math.atan2(imag, real) * 180) / Math.PI);
  });
  return { magnitudeDb, phaseDeg };
}

/** Radix-2 FFT magnitude spectrum of a uniformly sampled trace. */
export function fftSpectrum(
  sweep: number[],
  values: number[],
): Array<{ frequency: number; magnitudeDb: number }> {
  const count = values.length;
  if (count < 4 || sweep.length < 2) return [];
  let size = 1;
  while (size * 2 <= count) size *= 2;
  const dt = ((sweep[sweep.length - 1] as number) - (sweep[0] as number)) / (count - 1);
  if (!(dt > 0)) return [];
  const mean = values.reduce((sum, value) => sum + value, 0) / count;
  const real = new Float64Array(size);
  const imag = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
    real[i] = ((values[i] ?? 0) - mean) * window;
  }
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j] as number, real[i] as number];
      [imag[i], imag[j]] = [imag[j] as number, imag[i] as number];
    }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let i = 0; i < size; i += length) {
      let cwr = 1;
      let cwi = 0;
      for (let k = 0; k < length / 2; k++) {
        const ur = real[i + k] as number;
        const ui = imag[i + k] as number;
        const vr =
          (real[i + k + length / 2] as number) * cwr - (imag[i + k + length / 2] as number) * cwi;
        const vi =
          (real[i + k + length / 2] as number) * cwi + (imag[i + k + length / 2] as number) * cwr;
        real[i + k] = ur + vr;
        imag[i + k] = ui + vi;
        real[i + k + length / 2] = ur - vr;
        imag[i + k + length / 2] = ui - vi;
        [cwr, cwi] = [cwr * wr - cwi * wi, cwr * wi + cwi * wr];
      }
    }
  }
  const spectrum: Array<{ frequency: number; magnitudeDb: number }> = [];
  for (let bin = 1; bin < size / 2; bin++) {
    const magnitude = (2 * Math.hypot(real[bin] as number, imag[bin] as number)) / (size * 0.5);
    spectrum.push({
      frequency: bin / (size * dt),
      magnitudeDb: 20 * Math.log10(Math.max(magnitude, 1e-15)),
    });
  }
  return spectrum;
}

export function waveformCsv(result: SimulationResult): string {
  const header = [result.sweep.name, ...result.traces.map((trace) => trace.name)].join(',');
  const rows = result.sweep.values.map((sweepValue, index) =>
    [sweepValue, ...result.traces.map((trace) => trace.values[index] ?? '')].join(','),
  );
  return `${header}\n${rows.join('\n')}\n`;
}

// ------------------------------------------------- sweep / Monte Carlo

export interface SweepPlan {
  /** reference → value string per run */
  runs: Array<Record<string, string>>;
  labels: string[];
}

export function parameterSweep(reference: string, values: string[]): SweepPlan {
  return {
    runs: values.map((value) => ({ [reference]: value })),
    labels: values.map((value) => `${reference}=${value}`),
  };
}

/** Deterministic PRNG so Monte Carlo runs are reproducible. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export function monteCarloPlan(
  tolerances: Array<{
    reference: string;
    nominal: string;
    tolerancePercent: number;
    distribution?: 'gaussian' | 'uniform' | undefined;
  }>,
  runs: number,
  seed = 42,
): SweepPlan {
  const random = seededRandom(seed);
  const gaussian = () => {
    const u = Math.max(random(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };
  const plan: SweepPlan = { runs: [], labels: [] };
  for (let run = 0; run < runs; run++) {
    const values: Record<string, string> = {};
    for (const entry of tolerances) {
      const nominal = parseSpiceValue(entry.nominal) ?? 0;
      const spread = entry.tolerancePercent / 100;
      const factor =
        entry.distribution === 'uniform'
          ? 1 + (random() * 2 - 1) * spread
          : 1 + (gaussian() / 3) * spread;
      values[entry.reference] = formatSpiceValue(nominal * factor);
    }
    plan.runs.push(values);
    plan.labels.push(`MC ${run + 1}`);
  }
  return plan;
}

// ------------------------------------------------------------ diagnostics

export interface ConvergenceDiagnostic {
  problem: string;
  suggestion: string;
}

export function diagnoseNgspiceLog(log: string): ConvergenceDiagnostic[] {
  const diagnostics: ConvergenceDiagnostic[] = [];
  const lower = log.toLowerCase();
  if (lower.includes('gmin stepping failed') || lower.includes('source stepping failed')) {
    diagnostics.push({
      problem: 'DC operating point did not converge (gmin/source stepping failed)',
      suggestion:
        'Use the convergence options preset, add .nodeset estimates, or check for floating nodes',
    });
  }
  if (lower.includes('singular matrix') || lower.includes('check node')) {
    diagnostics.push({
      problem: 'Singular matrix — a node has no DC path to ground',
      suggestion:
        'Connect every net to ground through a component; add a 1 GΩ bleed resistor to floating nodes',
    });
  }
  if (lower.includes('timestep too small') || lower.includes('time step too small')) {
    diagnostics.push({
      problem: 'Transient timestep collapsed',
      suggestion:
        'Use method=gear (convergence preset), soften switch edges (pulse rise time), or relax abstol/vntol',
    });
  }
  if (
    lower.includes('no such') ||
    lower.includes('unknown parameter') ||
    lower.includes('error on line')
  ) {
    diagnostics.push({
      problem: 'Netlist error reported by ngspice',
      suggestion: 'Check the model assignment and value strings for the flagged device',
    });
  }
  if (lower.includes('iteration limit reached')) {
    diagnostics.push({
      problem: 'Iteration limit reached',
      suggestion: 'Raise itl1/itl4 via the convergence preset',
    });
  }
  return diagnostics;
}

// ------------------------------------------------------------ saved setup

export interface SimulationSetup {
  name: string;
  analysis: SimAnalysis;
  models: SimModelAssignment[];
  probes: SimProbe[];
  optionsPreset: OptionsPreset;
  directives: string[];
}

export function serializeSetup(setup: SimulationSetup): string {
  return JSON.stringify(setup, null, 2);
}

export function parseSetup(text: string): SimulationSetup {
  const parsed = JSON.parse(text) as Partial<SimulationSetup>;
  return {
    name: typeof parsed.name === 'string' ? parsed.name : 'Setup',
    analysis: parsed.analysis ?? { kind: 'op' },
    models: Array.isArray(parsed.models) ? parsed.models : [],
    probes: Array.isArray(parsed.probes) ? parsed.probes : [],
    optionsPreset: parsed.optionsPreset ?? 'default',
    directives: Array.isArray(parsed.directives) ? parsed.directives : [],
  };
}
