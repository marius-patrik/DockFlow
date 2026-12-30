import type { CadSketchEntity, CadSketchEntityRole } from '../cad-types';

/** Set the role of the given entity indexes (all when omitted). */
export function setEntityRole(
  entities: CadSketchEntity[],
  role: CadSketchEntityRole,
  indexes?: number[],
): CadSketchEntity[] {
  const wanted = indexes ? new Set(indexes) : null;
  return entities.map((e, i) => {
    if (wanted && !wanted.has(i)) return e;
    if (role === 'normal') {
      const { role: _dropped, ...rest } = e;
      return rest as CadSketchEntity;
    }
    return { ...e, role };
  });
}
