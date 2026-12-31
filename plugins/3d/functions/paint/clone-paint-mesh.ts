import type { BlenderMesh } from '../scene-types';
import { cloneSculptMesh } from '../sculpt';
import { paintDataOf } from './paint-data-of';

export function clonePaintMesh(mesh: BlenderMesh): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  result.paint = paintDataOf(mesh);
  return result;
}
