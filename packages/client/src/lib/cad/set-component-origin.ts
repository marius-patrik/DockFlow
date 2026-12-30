import type { CadDesign, CadTransform } from '../cad-types';

/** Set a definition's independent origin transform. */
export function setComponentOrigin(
  design: CadDesign,
  definitionId: string,
  origin: CadTransform | null,
): CadDesign {
  const definitions = design.componentDefinitions ?? [];
  if (!definitions.some((entry) => entry.id === definitionId))
    throw new Error(`unknown CAD component definition ${definitionId}`);
  return {
    ...design,
    componentDefinitions: definitions.map((entry) =>
      entry.id === definitionId ? { ...entry, origin: origin ?? undefined } : entry,
    ),
  };
}
