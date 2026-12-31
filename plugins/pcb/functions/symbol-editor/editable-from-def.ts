import { type SymbolDef, symbolUnitCount } from '../symbol-library';
import { defaultFields } from './default-fields';
import { editorPin } from './editor-pin';
import type {
  EditableSymbol,
  EditorGraphic,
  GraphicFill,
  GraphicStrokeStyle,
} from './symbol-editor-types';

export function editableFromDef(def: SymbolDef): EditableSymbol {
  const base = {
    name: def.name,
    referencePrefix: def.referencePrefix,
    footprint: def.footprint,
    datasheet: def.datasheet ?? '~',
    description: def.description,
  };
  return {
    libId: def.libId,
    ...base,
    keywords: def.keywords,
    footprintFilters: def.footprintFilters ?? [],
    unitCount: symbolUnitCount(def),
    fields: defaultFields(base),
    pins: def.pins.map(editorPin),
    graphics: def.graphics.map((graphic): EditorGraphic => {
      const common = {
        fill: 'none' as GraphicFill,
        strokeWidth: 0,
        strokeStyle: 'default' as GraphicStrokeStyle,
        unit: graphic.unit ?? 0,
        bodyStyle: graphic.bodyStyle ?? (1 as const),
      };
      switch (graphic.type) {
        case 'rectangle':
          return {
            ...common,
            type: 'rectangle',
            points: [
              [graphic.x1, graphic.y1],
              [graphic.x2, graphic.y2],
            ],
          };
        case 'line':
          return { ...common, type: 'line', points: graphic.points };
        case 'circle':
          return {
            ...common,
            type: 'circle',
            points: [[graphic.x, graphic.y]],
            radius: graphic.radius,
          };
        case 'arc':
          return {
            ...common,
            type: 'arc',
            points: [[graphic.x, graphic.y]],
            radius: graphic.radius,
            startAngle: graphic.startAngle,
            endAngle: graphic.endAngle,
          };
        case 'text':
          return {
            ...common,
            type: 'text',
            points: [[graphic.x, graphic.y]],
            text: graphic.text,
            size: graphic.size,
          };
        default:
          return { ...common, type: 'line', points: [] };
      }
    }),
  };
}
