import type { CadBody, CadDesign } from '../cad-types';
import { cleanName } from './bodies-clean-name';

/** Validated body records: ids/names present, duplicates dropped. */
export function normalizeBodies(design: CadDesign): CadBody[] {
  const seen = new Set<string>();
  const out: CadBody[] = [];
  for (const [index, body] of (design.bodies ?? []).entries()) {
    if (!body?.id || seen.has(body.id)) continue;
    seen.add(body.id);
    out.push({
      ...body,
      name: cleanName(body.name ?? '', `Body${index + 1}`),
      visible: body.visible ?? true,
      featureIds: body.featureIds ? [...new Set(body.featureIds)] : undefined,
    });
  }
  return out;
}
