import type { DrawingPrimitive, Segment } from './drawing-types';
import { EDGE_LAYERS, type ViewTransform } from './view-context';

export function segmentPrimitive(segment: Segment, transform: ViewTransform): DrawingPrimitive {
  const style = EDGE_LAYERS[segment.cls];
  return {
    kind: 'line',
    layer: style.layer,
    a: transform.toSheet(segment.a),
    b: transform.toSheet(segment.b),
    dash: style.dash,
    widthMm: style.widthMm,
  };
}
