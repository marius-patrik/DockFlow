export type PinElectricalType =
  | 'input'
  | 'output'
  | 'bidirectional'
  | 'tri_state'
  | 'passive'
  | 'free'
  | 'unspecified'
  | 'power_in'
  | 'power_out'
  | 'open_collector'
  | 'open_emitter'
  | 'no_connect';

export interface SymbolPin {
  number: string;
  name: string;
  x: number;
  y: number;
  angle: number; // direction pin points away from body, degrees
  length: number;
  electricalType: PinElectricalType;
  /** 0/absent = common to all units, 1..n = that unit only. */
  unit?: number | undefined;
  /** 1/absent = normal body, 2 = De Morgan alternate body. */
  bodyStyle?: 1 | 2 | undefined;
  /** KiCad pin graphic style (`line`, `inverted`, `clock`, …). */
  graphicStyle?: string | undefined;
  hidden?: boolean | undefined;
  /** Alternate pin names (KiCad pin alternates). */
  alternates?: string[] | undefined;
}

export type SymbolGraphic = (
  | { type: 'rectangle'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'line'; points: Array<[number, number]> }
  | { type: 'circle'; x: number; y: number; radius: number }
  | { type: 'arc'; x: number; y: number; radius: number; startAngle: number; endAngle: number }
  | { type: 'text'; x: number; y: number; text: string; size: number }
) & {
  /** 0/absent = common to all units, 1..n = that unit only. */
  unit?: number | undefined;
  /** 1/absent = normal body, 2 = De Morgan alternate body. */
  bodyStyle?: 1 | 2 | undefined;
};

export interface SymbolDef {
  /** Library-qualified id, e.g. `Device:R`. */
  libId: string;
  name: string;
  referencePrefix: string;
  description: string;
  keywords: string;
  footprint: string;
  datasheet?: string | undefined;
  footprintFilters?: string[] | undefined;
  pins: SymbolPin[];
  graphics: SymbolGraphic[];
}

/** Number of units in the package (1 for ordinary symbols). */
export function symbolUnitCount(def: SymbolDef): number {
  return Math.max(
    1,
    ...def.pins.map((pin) => pin.unit ?? 0),
    ...def.graphics.map((g) => g.unit ?? 0),
  );
}

/** Body styles the definition actually draws (always includes 1). */
export function symbolBodyStyles(def: SymbolDef): Array<1 | 2> {
  const hasAlternate =
    def.pins.some((pin) => pin.bodyStyle === 2) || def.graphics.some((g) => g.bodyStyle === 2);
  return hasAlternate ? [1, 2] : [1];
}

/**
 * Pins of one placed unit/body style. Common pins (unit 0) always show;
 * when the definition has no alternate drawing for the unit, style 1 is
 * used so a stale bodyStyle never hides every pin.
 */
export function symbolPinsFor(def: SymbolDef, unit = 1, bodyStyle: 1 | 2 = 1): SymbolPin[] {
  const inUnit = def.pins.filter((pin) => !pin.unit || pin.unit === unit);
  const styled = inUnit.filter((pin) => (pin.bodyStyle ?? 1) === bodyStyle);
  return styled.length > 0 ? styled : inUnit.filter((pin) => (pin.bodyStyle ?? 1) === 1);
}

/** Graphics of one placed unit/body style, same fallback as pins. */
export function symbolGraphicsFor(def: SymbolDef, unit = 1, bodyStyle: 1 | 2 = 1): SymbolGraphic[] {
  const inUnit = def.graphics.filter((graphic) => !graphic.unit || graphic.unit === unit);
  const styled = inUnit.filter((graphic) => (graphic.bodyStyle ?? 1) === bodyStyle);
  return styled.length > 0 ? styled : inUnit.filter((graphic) => (graphic.bodyStyle ?? 1) === 1);
}

export const pin = (
  number: string,
  name: string,
  x: number,
  y: number,
  angle: number,
  electricalType: PinElectricalType = 'passive',
  length = 2.54,
): SymbolPin => ({ number, name, x, y, angle, length, electricalType });

/** Quad 2-input NAND: four gate units (normal + De Morgan) and a power unit. */
export function quadNand(): SymbolDef {
  const gates: Array<[string, string, string]> = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['9', '10', '8'],
    ['12', '13', '11'],
  ];
  const pins: SymbolPin[] = [];
  const graphics: SymbolGraphic[] = [];
  gates.forEach(([a, b, out], index) => {
    const unit = index + 1;
    for (const bodyStyle of [1, 2] as const) {
      pins.push(
        {
          ...pin(a, 'A', -7.62, 1.27, 180, 'input'),
          unit,
          bodyStyle,
          graphicStyle: bodyStyle === 2 ? 'inverted' : 'line',
        },
        {
          ...pin(b, 'B', -7.62, -1.27, 180, 'input'),
          unit,
          bodyStyle,
          graphicStyle: bodyStyle === 2 ? 'inverted' : 'line',
        },
        {
          ...pin(out, 'Y', 5.08, 0, 0, 'output'),
          unit,
          bodyStyle,
          graphicStyle: bodyStyle === 1 ? 'inverted' : 'line',
        },
      );
      if (bodyStyle === 1) {
        graphics.push(
          {
            type: 'line',
            points: [
              [-5.08, 1.27],
              [-2.54, 1.27],
            ],
            unit,
            bodyStyle,
          },
          {
            type: 'line',
            points: [
              [-5.08, -1.27],
              [-2.54, -1.27],
            ],
            unit,
            bodyStyle,
          },
          {
            type: 'line',
            points: [
              [-2.54, 2.54],
              [-2.54, -2.54],
              [0, -2.54],
            ],
            unit,
            bodyStyle,
          },
          { type: 'arc', x: 0, y: 0, radius: 2.54, startAngle: -90, endAngle: 90, unit, bodyStyle },
          { type: 'circle', x: 3.175, y: 0, radius: 0.635, unit, bodyStyle },
          {
            type: 'line',
            points: [
              [3.81, 0],
              [5.08, 0],
            ],
            unit,
            bodyStyle,
          },
        );
      } else {
        graphics.push(
          {
            type: 'line',
            points: [
              [-5.08, 1.27],
              [-3.81, 1.27],
            ],
            unit,
            bodyStyle,
          },
          {
            type: 'line',
            points: [
              [-5.08, -1.27],
              [-3.81, -1.27],
            ],
            unit,
            bodyStyle,
          },
          { type: 'circle', x: -3.175, y: 1.27, radius: 0.635, unit, bodyStyle },
          { type: 'circle', x: -3.175, y: -1.27, radius: 0.635, unit, bodyStyle },
          {
            type: 'line',
            points: [
              [-2.54, 2.54],
              [-1.27, 0],
              [-2.54, -2.54],
              [0, -2.54],
              [2.54, 0],
              [0, 2.54],
              [-2.54, 2.54],
            ],
            unit,
            bodyStyle,
          },
          {
            type: 'line',
            points: [
              [2.54, 0],
              [5.08, 0],
            ],
            unit,
            bodyStyle,
          },
        );
      }
    }
  });
  pins.push(
    { ...pin('14', 'VCC', 0, 5.08, 90, 'power_in'), unit: 5 },
    { ...pin('7', 'GND', 0, -5.08, 270, 'power_in'), unit: 5 },
  );
  graphics.push({ type: 'rectangle', x1: -2.54, y1: 2.54, x2: 2.54, y2: -2.54, unit: 5 });
  return {
    libId: 'Logic:74HC00',
    name: '74HC00',
    referencePrefix: 'U',
    description: 'Quad 2-input NAND gate',
    keywords: 'nand gate logic quad 74hc00',
    footprint: 'Package_SO:SOIC-14_3.9x8.7mm_P1.27mm',
    datasheet: 'https://www.ti.com/lit/ds/symlink/sn74hc00.pdf',
    footprintFilters: ['SOIC*14*', 'DIP*14*'],
    pins,
    graphics,
  };
}
