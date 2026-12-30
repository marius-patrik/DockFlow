import type { CadDesign } from '../cad-types';
import { requireBody } from './bodies-require-body';
import { withBodies } from './bodies-with-bodies';
import { normalizeBodies } from './normalize-bodies';

export function removeBody(design: CadDesign, bodyId: string): CadDesign {
  requireBody(design, bodyId);
  return withBodies(
    design,
    normalizeBodies(design).filter((body) => body.id !== bodyId),
  );
}
