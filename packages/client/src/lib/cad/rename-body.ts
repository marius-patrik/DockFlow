import type { CadDesign } from '../cad-types';
import { cleanName } from './bodies-clean-name';
import { requireBody } from './bodies-require-body';
import { withBodies } from './bodies-with-bodies';
import { normalizeBodies } from './normalize-bodies';

export function renameBody(design: CadDesign, bodyId: string, name: string): CadDesign {
  requireBody(design, bodyId);
  return withBodies(
    design,
    normalizeBodies(design).map((body) =>
      body.id === bodyId ? { ...body, name: cleanName(name, body.name) } : body,
    ),
  );
}
