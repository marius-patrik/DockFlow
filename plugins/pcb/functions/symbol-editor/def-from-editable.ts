import type { SymbolDef } from '../symbol-library';
import type { EditableSymbol } from './symbol-editor-types';

/** Strip editor-only data back to the interchange model for serialisation. */
export function defFromEditable(symbol: EditableSymbol): SymbolDef {
  return {
    libId: symbol.libId,
    name: symbol.name,
    referencePrefix: symbol.referencePrefix,
    description: symbol.description,
    keywords: symbol.keywords,
    footprint: symbol.footprint,
    ...(symbol.datasheet && symbol.datasheet !== '~' ? { datasheet: symbol.datasheet } : {}),
    ...(symbol.footprintFilters.length ? { footprintFilters: symbol.footprintFilters } : {}),
    pins: symbol.pins.map((pin) => ({
      number: pin.number,
      name: pin.name,
      x: pin.x,
      y: pin.y,
      angle: pin.angle,
      length: pin.length,
      electricalType: pin.electricalType,
      ...(pin.unit ? { unit: pin.unit } : {}),
      ...(pin.bodyStyle === 2 ? { bodyStyle: 2 as const } : {}),
      ...(pin.graphicStyle !== 'line' ? { graphicStyle: pin.graphicStyle } : {}),
      ...(pin.alternates.length
        ? { alternates: pin.alternates.map((alternate) => alternate.name) }
        : {}),
    })),
    graphics: symbol.graphics.flatMap((graphic): SymbolDef['graphics'] => {
      const [first, second] = graphic.points;
      if (!first) return [];
      const tag = {
        ...(graphic.unit ? { unit: graphic.unit } : {}),
        ...(graphic.bodyStyle === 2 ? { bodyStyle: 2 as const } : {}),
      };
      switch (graphic.type) {
        case 'rectangle':
          return second
            ? [
                {
                  type: 'rectangle',
                  x1: first[0],
                  y1: first[1],
                  x2: second[0],
                  y2: second[1],
                  ...tag,
                },
              ]
            : [];
        case 'line':
        case 'polygon':
        case 'bezier':
          return [{ type: 'line', points: graphic.points, ...tag }];
        case 'circle':
          return [
            { type: 'circle', x: first[0], y: first[1], radius: graphic.radius ?? 1, ...tag },
          ];
        case 'arc':
          return [
            {
              type: 'arc',
              x: first[0],
              y: first[1],
              radius: graphic.radius ?? 1,
              startAngle: graphic.startAngle ?? 0,
              endAngle: graphic.endAngle ?? 90,
              ...tag,
            },
          ];
        case 'text':
          return [
            {
              type: 'text',
              x: first[0],
              y: first[1],
              text: graphic.text ?? '',
              size: graphic.size ?? 1.27,
              ...tag,
            },
          ];
        default:
          return [];
      }
    }),
  };
}
