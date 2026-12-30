import type { CadDesign } from '../cad-types';
import { normalizeCadVersioning } from './normalize-cad-versioning';
import type { CadReferenceStatus } from './versioning';

export function cadReferenceStatus(
  design: CadDesign,
  latestByDesignId: ReadonlyMap<number, number>,
): CadReferenceStatus[] {
  const pins = normalizeCadVersioning(design.versioning).referencePins;
  return (design.componentDefinitions ?? [])
    .filter((definition) => definition.externalDesignId !== undefined)
    .map((definition) => {
      const designId = definition.externalDesignId as number;
      const pinnedVersion = pins[definition.id]?.version ?? null;
      const latestVersion = latestByDesignId.get(designId) ?? null;
      return {
        definitionId: definition.id,
        definitionName: definition.name,
        designId,
        pinnedVersion,
        latestVersion,
        outOfDate:
          pinnedVersion !== null && latestVersion !== null && latestVersion > pinnedVersion,
      };
    });
}
