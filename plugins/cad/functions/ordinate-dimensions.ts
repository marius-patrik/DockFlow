import type { CadPointRef, CadSketchEntity } from '../cad-types';
import { entityPoint } from './entity-point';
import { formatDimensionValue } from './format-dimension-value';
import type { DimensionFormatOptions, OrdinateDimension, SketchPoint } from './sketch-dimensions';

/** Ordinate dimensions from a datum point, sorted along the axis. */
export function ordinateDimensions(
  entities: CadSketchEntity[],
  datum: SketchPoint = [0, 0],
  axis: 'x' | 'y' = 'x',
  options: DimensionFormatOptions & { offset?: number | undefined } = {},
): OrdinateDimension[] {
  const offset = options.offset ?? 12;
  const seen = new Set<string>();
  const out: OrdinateDimension[] = [];
  entities.forEach((entity, index) => {
    const points: CadPointRef['point'][] = entity.type === 'circle' ? ['center'] : ['start', 'end'];
    for (const point of points) {
      const p = entityPoint(entity, point);
      const key = `${p[0].toFixed(6)},${p[1].toFixed(6)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const value = axis === 'x' ? p[0] - datum[0] : p[1] - datum[1];
      const leaderEnd: SketchPoint =
        axis === 'x' ? [p[0], datum[1] - offset] : [datum[0] - offset, p[1]];
      out.push({
        entity: index,
        point,
        axis,
        value,
        formatted: formatDimensionValue(value, options),
        leader: [p, leaderEnd],
        textAnchor: leaderEnd,
      });
    }
  });
  return out.sort((a, b) => a.value - b.value);
}
