import type { CadDesign } from '../cad-types';

/** Insert a component instance carrying a chosen configuration. */
export function insertConfiguredInstance(
  design: CadDesign,
  configurationId: string,
  id: string,
  name: string,
): { document: CadDesign; instanceId: string } {
  const configuration = (design.configurations ?? []).find((entry) => entry.id === configurationId);
  if (!configuration) throw new Error(`unknown CAD configuration ${configurationId}`);
  const definitionId =
    Object.values(configuration.componentChoices ?? {})[0] ??
    (design.componentDefinitions ?? [])[0]?.id;
  if (!definitionId) throw new Error('no component definition to insert');
  return {
    instanceId: id,
    document: {
      ...design,
      components: [
        ...(design.components ?? []),
        {
          id,
          name,
          definitionId,
          configurationId,
          transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
        },
      ],
    },
  };
}
