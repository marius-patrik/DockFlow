import type { CadFeature, CadSketchEntity } from '../../cad-types';

export function hexSketch(id: string, name: string, acrossFlats: number): CadFeature {
  const radius = acrossFlats / Math.sqrt(3);
  const entities: CadSketchEntity[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = ((i + 1) / 6) * Math.PI * 2;
    entities.push({
      type: 'line',
      x1: radius * Math.cos(a),
      y1: radius * Math.sin(a),
      x2: radius * Math.cos(b),
      y2: radius * Math.sin(b),
    });
  }
  return { id, kind: 'sketch', name, plane: 'XY', entities, constraints: [] };
}
