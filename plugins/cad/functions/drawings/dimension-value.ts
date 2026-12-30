import type { CadDesign, CadDrawingDimension } from '../../cad-types';
import { holeCallout } from '../hole-callout';
import { holeFeatures } from '../hole-features';
import { toleranceText } from '../tolerance-text';
import { dot } from './dot';
import { length3 } from './length3';
import { normalize } from './normalize';
import { project } from './project';
import { sub } from './sub';
import type { ViewTransform } from './view-context';

export function dimensionValue(
  dimension: CadDrawingDimension,
  transform: ViewTransform,
  design: CadDesign,
): { value: number; text: string } {
  const precision = dimension.precision ?? 2;
  const hole = dimension.holeFeatureId
    ? holeFeatures(design).find((h) => h.id === dimension.holeFeatureId)
    : undefined;
  let value = 0;
  let prefix = dimension.prefix ?? '';
  const points = dimension.points.map((point) => project(point, transform.basis).xy);
  switch (dimension.kind) {
    case 'linear-horizontal':
      value = Math.abs((points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0));
      break;
    case 'linear-vertical':
      value = Math.abs((points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0));
      break;
    case 'ordinate':
      value = Math.abs(points[1]?.[0] ?? 0);
      break;
    case 'diameter':
      value = hole
        ? hole.diameter
        : 2 *
          Math.hypot(
            (points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0),
            (points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0),
          );
      prefix = `⌀${prefix}`;
      break;
    case 'radius':
      value = hole
        ? hole.diameter / 2
        : Math.hypot(
            (points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0),
            (points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0),
          );
      prefix = `R${prefix}`;
      break;
    case 'angle': {
      const [a = [0, 0, 0], vertex = [0, 0, 0], b = [0, 0, 0]] = dimension.points;
      const va = sub(a, vertex);
      const vb = sub(b, vertex);
      value =
        (Math.acos(Math.min(1, Math.max(-1, dot(normalize(va), normalize(vb))))) * 180) / Math.PI;
      break;
    }
    case 'arc-length': {
      const [centre = [0, 0, 0], start = [0, 0, 0], end = [0, 0, 0]] = dimension.points;
      const radius = length3(sub(start, centre));
      const angle = Math.acos(
        Math.min(1, Math.max(-1, dot(normalize(sub(start, centre)), normalize(sub(end, centre))))),
      );
      value = radius * angle;
      prefix = `⌒${prefix}`;
      break;
    }
    default:
      value =
        points.length >= 2
          ? Math.hypot(
              (points[1]?.[0] ?? 0) - (points[0]?.[0] ?? 0),
              (points[1]?.[1] ?? 0) - (points[0]?.[1] ?? 0),
            )
          : 0;
  }
  const suffix = dimension.kind === 'angle' ? '°' : (dimension.suffix ?? '');
  const measured = `${prefix}${value.toFixed(precision)}${suffix}${toleranceText(dimension, value)}`;
  const text = dimension.overrideValue
    ? `${dimension.overrideValue} (override, measured ${measured})`
    : hole && (dimension.kind === 'diameter' || dimension.kind === 'radius')
      ? `${measured} ${holeCallout(hole)}`
      : measured;
  return { value, text };
}
