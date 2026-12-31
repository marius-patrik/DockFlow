import { pin } from '@dockflow/lib/pcb/symbol-library/pin';
import { quadNand } from '@dockflow/lib/pcb/symbol-library/quad-nand';
import type { SymbolDef } from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

/** Built-in starter library; official KiCad libraries drop in as .kicad_sym. */
export const BUILTIN_SYMBOLS: SymbolDef[] = [
  {
    libId: 'Device:R',
    name: 'R',
    referencePrefix: 'R',
    description: 'Resistor',
    keywords: 'resistor',
    footprint: 'Resistor_SMD:R_0603_1608Metric',
    pins: [pin('1', '~', 0, 3.81, 90), pin('2', '~', 0, -3.81, 270)],
    graphics: [{ type: 'rectangle', x1: -1.016, y1: 2.54, x2: 1.016, y2: -2.54 }],
  },
  {
    libId: 'Device:C',
    name: 'C',
    referencePrefix: 'C',
    description: 'Capacitor',
    keywords: 'capacitor',
    footprint: 'Capacitor_SMD:C_0603_1608Metric',
    pins: [pin('1', '~', 0, 3.81, 90), pin('2', '~', 0, -3.81, 270)],
    graphics: [
      {
        type: 'line',
        points: [
          [-2.032, 0.762],
          [2.032, 0.762],
        ],
      },
      {
        type: 'line',
        points: [
          [-2.032, -0.762],
          [2.032, -0.762],
        ],
      },
      {
        type: 'line',
        points: [
          [0, 3.81],
          [0, 0.762],
        ],
      },
      {
        type: 'line',
        points: [
          [0, -0.762],
          [0, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'Device:L',
    name: 'L',
    referencePrefix: 'L',
    description: 'Inductor',
    keywords: 'inductor coil',
    footprint: 'Inductor_SMD:L_0603_1608Metric',
    pins: [pin('1', '~', 0, 3.81, 90), pin('2', '~', 0, -3.81, 270)],
    graphics: [
      { type: 'arc', x: 0, y: 1.27, radius: 1.27, startAngle: 90, endAngle: 270 },
      { type: 'arc', x: 0, y: -1.27, radius: 1.27, startAngle: 90, endAngle: 270 },
      {
        type: 'line',
        points: [
          [0, 3.81],
          [0, 2.54],
        ],
      },
      {
        type: 'line',
        points: [
          [0, -2.54],
          [0, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'Device:LED',
    name: 'LED',
    referencePrefix: 'D',
    description: 'Light emitting diode',
    keywords: 'led diode',
    footprint: 'LED_SMD:LED_0603_1608Metric',
    pins: [pin('2', 'K', 0, 3.81, 90), pin('1', 'A', 0, -3.81, 270)],
    graphics: [
      {
        type: 'line',
        points: [
          [-1.27, 1.27],
          [1.27, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, -1.27],
          [1.27, -1.27],
          [0, 1.27],
          [-1.27, -1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, 3.81],
          [0, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, -1.27],
          [0, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'Device:D',
    name: 'D',
    referencePrefix: 'D',
    description: 'Diode',
    keywords: 'diode rectifier',
    footprint: 'Diode_SMD:D_SOD-123',
    pins: [pin('1', 'K', 0, 3.81, 90), pin('2', 'A', 0, -3.81, 270)],
    graphics: [
      {
        type: 'line',
        points: [
          [-1.27, 1.27],
          [1.27, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, -1.27],
          [1.27, -1.27],
          [0, 1.27],
          [-1.27, -1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, 3.81],
          [0, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, -1.27],
          [0, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'Device:Q_NPN_BCE',
    name: 'Q_NPN_BCE',
    referencePrefix: 'Q',
    description: 'NPN transistor',
    keywords: 'transistor npn bjt',
    footprint: 'Package_TO_SOT_SMD:SOT-23',
    pins: [
      pin('1', 'B', -5.08, 0, 180, 'input'),
      pin('2', 'C', 2.54, 5.08, 90),
      pin('3', 'E', 2.54, -5.08, 270),
    ],
    graphics: [
      { type: 'circle', x: 0, y: 0, radius: 3.81 },
      {
        type: 'line',
        points: [
          [-5.08, 0],
          [-1.27, 0],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, 2.54],
          [-1.27, -2.54],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, 1.27],
          [2.54, 5.08],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, -1.27],
          [2.54, -5.08],
        ],
      },
    ],
  },
  {
    libId: 'Amplifier_Operational:OPAMP',
    name: 'OPAMP',
    referencePrefix: 'U',
    description: 'Operational amplifier',
    keywords: 'opamp amplifier',
    footprint: 'Package_SO:SOIC-8_3.9x4.9mm_P1.27mm',
    pins: [
      pin('2', '-', -7.62, 2.54, 180, 'input'),
      pin('3', '+', -7.62, -2.54, 180, 'input'),
      pin('1', 'OUT', 7.62, 0, 0, 'output'),
      pin('7', 'V+', 0, 7.62, 90, 'power_in'),
      pin('4', 'V-', 0, -7.62, 270, 'power_in'),
    ],
    graphics: [
      {
        type: 'line',
        points: [
          [-5.08, 5.08],
          [-5.08, -5.08],
          [5.08, 0],
          [-5.08, 5.08],
        ],
      },
    ],
  },
  {
    libId: 'power:GND',
    name: 'GND',
    referencePrefix: '#PWR',
    description: 'Ground',
    keywords: 'ground power',
    footprint: '',
    pins: [pin('1', 'GND', 0, 0, 90, 'power_in', 0)],
    graphics: [
      {
        type: 'line',
        points: [
          [0, 0],
          [0, -1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-2.54, -1.27],
          [2.54, -1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, -2.54],
          [1.27, -2.54],
        ],
      },
      {
        type: 'line',
        points: [
          [-0.635, -3.81],
          [0.635, -3.81],
        ],
      },
    ],
  },
  {
    libId: 'power:VCC',
    name: 'VCC',
    referencePrefix: '#PWR',
    description: 'VCC power',
    keywords: 'vcc power supply',
    footprint: '',
    pins: [pin('1', 'VCC', 0, 0, 270, 'power_in', 0)],
    graphics: [
      {
        type: 'line',
        points: [
          [0, 0],
          [0, 2.54],
        ],
      },
      {
        type: 'line',
        points: [
          [-1.27, 2.54],
          [1.27, 2.54],
        ],
      },
    ],
  },
  {
    libId: 'Device:SW_Push',
    name: 'SW_Push',
    referencePrefix: 'SW',
    description: 'Push button switch',
    keywords: 'switch button',
    footprint: 'Button_Switch_SMD:SW_SPST_TL3342',
    pins: [pin('1', '~', -5.08, 0, 180), pin('2', '~', 5.08, 0, 0)],
    graphics: [
      { type: 'circle', x: -2.54, y: 0, radius: 0.635 },
      { type: 'circle', x: 2.54, y: 0, radius: 0.635 },
      {
        type: 'line',
        points: [
          [-2.54, 1.27],
          [2.54, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [0, 1.27],
          [0, 2.54],
        ],
      },
    ],
  },
  quadNand(),
  {
    libId: 'power:PWR_FLAG',
    name: 'PWR_FLAG',
    referencePrefix: '#FLG',
    description: 'Power flag: marks a net as driven for ERC',
    keywords: 'power flag erc driven',
    footprint: '',
    pins: [pin('1', 'PWR_FLAG', 0, 0, 270, 'power_out', 0)],
    graphics: [
      {
        type: 'line',
        points: [
          [0, 0],
          [0, 1.27],
          [-1.27, 2.54],
          [1.27, 2.54],
          [0, 1.27],
        ],
      },
    ],
  },
  {
    libId: 'Jumper:NetTie_2',
    name: 'NetTie_2',
    referencePrefix: 'NT',
    description: 'Net tie, 2 pads',
    keywords: 'net tie jumper kelvin',
    footprint: 'NetTie:NetTie-2_SMD_Pad1.0mm',
    pins: [pin('1', '1', -5.08, 0, 180), pin('2', '2', 5.08, 0, 0)],
    graphics: [{ type: 'rectangle', x1: -2.54, y1: 1.27, x2: 2.54, y2: -1.27 }],
  },
  {
    libId: 'Jumper:Jumper_2_Bridged',
    name: 'Jumper_2_Bridged',
    referencePrefix: 'JP',
    description: 'Solder jumper, 2 pads, bridged',
    keywords: 'jumper solder bridge',
    footprint: 'Jumper:SolderJumper-2_P1.3mm_Open_TrianglePad1.0x1.5mm',
    pins: [pin('1', '1', -5.08, 0, 180), pin('2', '2', 5.08, 0, 0)],
    graphics: [
      {
        type: 'line',
        points: [
          [-2.54, 1.27],
          [2.54, 1.27],
          [2.54, -1.27],
          [-2.54, -1.27],
          [-2.54, 1.27],
        ],
      },
      {
        type: 'line',
        points: [
          [-2.54, 0],
          [2.54, 0],
        ],
      },
    ],
  },
  {
    libId: 'TestPoint:TestPoint',
    name: 'TestPoint',
    referencePrefix: 'TP',
    description: 'Test point',
    keywords: 'test point probe',
    footprint: 'TestPoint:TestPoint_Pad_D1.5mm',
    pins: [pin('1', '1', 0, -2.54, 270)],
    graphics: [{ type: 'circle', x: 0, y: 0, radius: 1.27 }],
  },
  {
    libId: 'Mechanical:MountingHole',
    name: 'MountingHole',
    referencePrefix: 'H',
    description: 'Mounting hole',
    keywords: 'mounting hole screw mechanical',
    footprint: 'MountingHole:MountingHole_3.2mm_M3',
    pins: [pin('1', '1', 0, -3.81, 270)],
    graphics: [
      { type: 'circle', x: 0, y: 0, radius: 2.54 },
      { type: 'circle', x: 0, y: 0, radius: 1.27 },
    ],
  },
  {
    libId: 'Graphic:Logo',
    name: 'Logo',
    referencePrefix: '#LOGO',
    description: 'Logo / graphic symbol (no electrical pins)',
    keywords: 'logo graphic artwork silkscreen',
    footprint: '',
    pins: [],
    graphics: [{ type: 'rectangle', x1: -5.08, y1: 5.08, x2: 5.08, y2: -5.08 }],
  },
];
