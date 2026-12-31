import type { BlenderGreasePencilPoint, BlenderGreasePencilStroke } from '../scene-types';
import { clone } from './clone';

export function mapPoints(
  strokes: BlenderGreasePencilStroke[],
  fn: (entry: BlenderGreasePencilPoint, strokeIndex: number, pointIndex: number) => void,
): BlenderGreasePencilStroke[] {
  const copy = clone(strokes);
  copy.forEach((stroke, strokeIndex) => {
    stroke.points.forEach((entry, pointIndex) => {
      fn(entry, strokeIndex, pointIndex);
    });
  });
  return copy;
}
