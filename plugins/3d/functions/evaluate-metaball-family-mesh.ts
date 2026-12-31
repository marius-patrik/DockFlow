import { evaluateMetaballMesh } from './evaluate-metaball-mesh';
import { metaballFamily } from './metaball-family';
import type { BlenderMesh, BlenderObject, BlenderSceneDocument } from './scene-types';

/** Evaluated family mesh for the basis object; null for non-basis
 * members (they render as element helpers) and empty fields. */
export function evaluateMetaballFamilyMesh(
  document: BlenderSceneDocument,
  object: BlenderObject,
  render = false,
): BlenderMesh | null {
  const family = metaballFamily(document, object);
  if (!family || family.basis.id !== object.id || !object.metaball) return null;
  return evaluateMetaballMesh(
    object.metaball,
    render ? object.metaball.renderResolution : object.metaball.resolution,
    family.elements,
  );
}
