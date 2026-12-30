import type { CadBody, CadDesign } from '../cad-types';
import { normalizeBodies } from './normalize-bodies';

export function requireBody(design: CadDesign, bodyId: string): CadBody {
  const body = normalizeBodies(design).find((entry) => entry.id === bodyId);
  if (!body) throw new Error(`unknown CAD body ${bodyId}`);
  return body;
}
