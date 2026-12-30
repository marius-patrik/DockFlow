import { evaluateCurveMesh } from '../../functions/evaluate-curve-mesh';
import { evaluateMetaballFamilyMesh } from '../../functions/evaluate-metaball-family-mesh';
import { evaluateModifiers } from '../../functions/evaluate-modifiers';
import { evaluateSurfaceMesh } from '../../functions/evaluate-surface-mesh';
import { evaluateVolumeMesh } from '../../functions/evaluate-volume-mesh';
import { greasePencilMesh } from '../../functions/grease-pencil';
import type { BlenderMesh } from '../../functions/scene-types/part-01';
import type { BlenderObject } from '../../functions/scene-types/part-02';
import type { BlenderSceneDocument } from '../../functions/scene-types/part-04';

import { displayMesh } from './display-mesh';

/** Grease pencil data lives on document.greasePencils (server
 * operators mutate that list); an object of kind 'greasePencil' only
 * references it, by embedded id or its own id/name. Embedded data is
 * the fallback for documents saved before the document-level list. */
function greasePencilDisplayMesh(
  object: BlenderObject,
  document?: BlenderSceneDocument,
): BlenderMesh | null {
  const data =
    document?.greasePencils?.find(
      (entry) =>
        entry.id === object.greasePencil?.id ||
        entry.id === object.id ||
        entry.name === object.name,
    ) ?? object.greasePencil;
  return data ? greasePencilMesh(data, 1, true) : null;
}

/** Object-mode display: modifier stack evaluated (client echo of the
 * server evaluation); edit mode keeps the base cage. */
export function evaluatedMesh(
  object: BlenderObject,
  document?: BlenderSceneDocument,
): BlenderMesh | null {
  const base =
    displayMesh(object) ??
    (object.kind === 'curve' && object.curve
      ? evaluateCurveMesh(object.curve)
      : object.kind === 'surface' && object.surface
        ? evaluateSurfaceMesh(object.surface)
        : object.kind === 'metaball' && document && object.metaball?.display !== 'bounds'
          ? evaluateMetaballFamilyMesh(document, object)
          : object.kind === 'volume' &&
              object.volume &&
              (object.volume.display === 'mesh' || object.volume.display === 'wire')
            ? evaluateVolumeMesh(object.volume)
            : object.kind === 'greasePencil'
              ? greasePencilDisplayMesh(object, document)
              : null);
  if (!base) return null;
  if ((object.modifiers?.length ?? 0) === 0) return base;
  const evaluated = evaluateModifiers(base, object.modifiers, {
    object,
    objects: document?.objects ?? [],
    ...(document ? { document } : {}),
  });
  // Face material assignment survives modifiers that keep face count.
  if (base.faceMaterialIndices && evaluated.faces.length === base.faces.length) {
    evaluated.faceMaterialIndices = [...base.faceMaterialIndices];
  }
  if (base.uv && evaluated.faces.length === base.faces.length) {
    evaluated.uv = base.uv;
  }
  return evaluated;
}
