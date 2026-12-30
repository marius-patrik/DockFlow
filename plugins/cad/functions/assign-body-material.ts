import type { CadDesign } from '../cad-types';
import { requireBody } from './bodies-require-body';
import { withBodies } from './bodies-with-bodies';
import { findMaterial } from './find-material';
import { normalizeBodies } from './normalize-bodies';

/** Per-body material (§10); null clears back to component/body default. */
export function assignBodyMaterial(
  design: CadDesign,
  bodyId: string,
  materialId: string | null,
): CadDesign {
  requireBody(design, bodyId);
  if (materialId !== null && !findMaterial(design, materialId))
    throw new Error(`unknown CAD material ${materialId}`);
  return withBodies(
    design,
    normalizeBodies(design).map((body) =>
      body.id === bodyId ? { ...body, materialId: materialId ?? undefined } : body,
    ),
  );
}
