export const SUFFIXES: Array<[RegExp, number]> = [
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

export const FORBIDDEN = [
  /^\s*\.(control|endc|shell|system|exec|include|lib|endl|save|plot|print|four|meas|measure)\b/i,
  /\b(shell|system|exec|source|cd|write|wrdata|gnuplot)\b/i,
];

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
