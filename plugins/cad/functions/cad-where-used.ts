import { normalizeCadVersioning } from './normalize-cad-versioning';
import type { CadWhereUsedEntry } from './versioning';

export function cadWhereUsed(
  designId: number,
  entries: CadWhereUsedEntry[],
): Array<{ id: number; name: string; via: 'assembly-reference' | 'branch' }> {
  const used: Array<{ id: number; name: string; via: 'assembly-reference' | 'branch' }> = [];
  for (const entry of entries) {
    if (entry.id === designId) continue;
    if (
      (entry.design.componentDefinitions ?? []).some(
        (definition) => definition.externalDesignId === designId,
      )
    ) {
      used.push({ id: entry.id, name: entry.name, via: 'assembly-reference' });
    } else if (
      normalizeCadVersioning(entry.design.versioning).branchedFrom?.designId === designId
    ) {
      used.push({ id: entry.id, name: entry.name, via: 'branch' });
    }
  }
  return used;
}
