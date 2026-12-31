import { pin } from '@dockflow/lib/pcb/symbol-library/pin';
import type {
  SymbolDef,
  SymbolGraphic,
  SymbolPin,
} from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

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
