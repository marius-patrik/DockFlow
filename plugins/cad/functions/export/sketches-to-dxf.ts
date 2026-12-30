import type { CadSketchFeature } from '../../cad-types';
import { arcCentre } from './arc-centre';
import { dxfInsunits } from './dxf-insunits';
import { exportUnitScale } from './export-unit-scale';
import type { CadExportUnit } from './part-01';

/**
 * DXF (R12 ASCII) from sketches: one layer per sketch (sanitised
 * sketch name), `$INSUNITS` header, coordinates scaled to the unit.
 * Construction entities are not modelled separately in the sketch
 * document, so every entity lands on its sketch layer.
 */
export function sketchesToDxf(
  sketches: CadSketchFeature[],
  unit: CadExportUnit = 'mm',
): { dxf: string; entities: number; layers: string[] } {
  const scale = exportUnitScale(unit);
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    String(dxfInsunits(unit)),
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];
  const layers: string[] = [];
  let entities = 0;
  const num = (value: number) => (value * scale).toFixed(6);
  for (const sketch of sketches) {
    const layer =
      sketch.name.replace(/[^\w-]+/g, '_').slice(0, 60) || `Sketch_${layers.length + 1}`;
    if (!layers.includes(layer)) layers.push(layer);
    for (const entity of sketch.entities) {
      if (entity.type === 'line') {
        lines.push(
          '0',
          'LINE',
          '8',
          layer,
          '10',
          num(entity.x1),
          '20',
          num(entity.y1),
          '30',
          '0',
          '11',
          num(entity.x2),
          '21',
          num(entity.y2),
          '31',
          '0',
        );
        entities++;
      } else if (entity.type === 'circle') {
        lines.push(
          '0',
          'CIRCLE',
          '8',
          layer,
          '10',
          num(entity.cx),
          '20',
          num(entity.cy),
          '30',
          '0',
          '40',
          num(entity.r),
        );
        entities++;
      } else {
        const arc = arcCentre(entity);
        if (!arc) continue;
        lines.push(
          '0',
          'ARC',
          '8',
          layer,
          '10',
          num(arc.cx),
          '20',
          num(arc.cy),
          '30',
          '0',
          '40',
          num(arc.r),
          '50',
          arc.startDeg.toFixed(6),
          '51',
          arc.endDeg.toFixed(6),
        );
        entities++;
      }
    }
  }
  lines.push('0', 'ENDSEC', '0', 'EOF');
  return { dxf: `${lines.join('\n')}\n`, entities, layers };
}
