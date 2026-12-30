import { evaluateTextMesh } from '@dockflow/plugin-3d/functions/evaluate-text-mesh';
import type { BlenderObject, BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { followPathOf } from './blender-text-follow-path-of';
import { shapeTextLines } from './blender-text-shape-text-lines';

/** Re-evaluate a text object's cached mesh from its text data. */
export async function refreshTextMesh(
  document: BlenderSceneDocument,
  object: BlenderObject,
): Promise<void> {
  if (object.kind !== 'text' || !object.text) return;
  const lines = await shapeTextLines(object.text);
  object.mesh = evaluateTextMesh(object.text, lines, followPathOf(document, object.text));
}
