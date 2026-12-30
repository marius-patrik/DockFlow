import type { CadDesign } from '../cad-types';
import { requireBody } from './bodies-require-body';
import { withBodies } from './bodies-with-bodies';
import { normalizeBodies } from './normalize-bodies';

export function setBodyVisible(design: CadDesign, bodyId: string, visible: boolean): CadDesign {
  requireBody(design, bodyId);
  return withBodies(
    design,
    normalizeBodies(design).map((body) => (body.id === bodyId ? { ...body, visible } : body)),
  );
}
