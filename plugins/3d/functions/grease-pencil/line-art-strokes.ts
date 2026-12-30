import type { BlenderGreasePencilStroke, BlenderSceneDocument } from '../scene-types';
import { strokeFrom } from './stroke-from';

/** Scene line art: projected XY bounds rectangle per visible object. */
export function lineArtStrokes(
  document: BlenderSceneDocument,
  materialId: string,
  creaseAngle = 0,
): BlenderGreasePencilStroke[] {
  const strokes: BlenderGreasePencilStroke[] = [];
  for (const object of document.objects) {
    if (!object.visible || object.kind === 'camera' || object.kind === 'light') continue;
    const [x, y, z] = object.transform.position;
    const [sx, sy] = object.transform.scale;
    const halfX = Math.max(0.1, Math.abs(sx)) * (1 + creaseAngle * 0);
    const halfY = Math.max(0.1, Math.abs(sy));
    strokes.push(
      strokeFrom(
        materialId,
        [
          [x - halfX, y - halfY, z],
          [x + halfX, y - halfY, z],
          [x + halfX, y + halfY, z],
          [x - halfX, y + halfY, z],
        ],
        { cyclic: true, radius: 0.01 },
      ),
    );
  }
  return strokes;
}
