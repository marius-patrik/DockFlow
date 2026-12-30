import type { BlenderGreasePencil, BlenderSceneDocument } from '../scene-types';
import { normalizeGreasePencils } from './normalize-grease-pencils';

export function activeGp(document: BlenderSceneDocument, id?: string): BlenderGreasePencil {
  const list = normalizeGreasePencils(document);
  const gp = list.find((entry) => entry.id === id) ?? list[0];
  if (!gp) throw new Error('No grease pencil data-block; add one first');
  return gp;
}
