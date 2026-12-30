import type { CadDesign } from '../cad-types';

/**
 * Apply the active configuration: parameter values override (the
 * variant value wins over any expression), listed features are forced
 * suppressed, component instances swap definitions. References to
 * parameters/features/instances that no longer exist are warnings,
 * never silent drops.
 */
export function applyActiveConfiguration(document: CadDesign): {
  document: CadDesign;
  warnings: string[];
} {
  const configuration = (document.configurations ?? []).find(
    (entry) => entry.id === document.activeConfigurationId,
  );
  if (!configuration) {
    return {
      document,
      warnings: document.activeConfigurationId
        ? [`active configuration ${document.activeConfigurationId} no longer exists`]
        : [],
    };
  }
  const warnings: string[] = [];
  const parameterNames = new Set((document.parameters ?? []).map((p) => p.name));
  for (const name of Object.keys(configuration.parameterValues ?? {})) {
    if (!parameterNames.has(name)) {
      warnings.push(`configuration ${configuration.name}: unknown parameter ${name}`);
    }
  }
  const featureIds = new Set(document.features.map((f) => f.id));
  for (const id of configuration.suppressedFeatureIds ?? []) {
    if (!featureIds.has(id)) {
      warnings.push(`configuration ${configuration.name}: unknown feature ${id}`);
    }
  }
  const definitionIds = new Set((document.componentDefinitions ?? []).map((d) => d.id));
  for (const [instanceId, definitionId] of Object.entries(configuration.componentChoices ?? {})) {
    if (!(document.components ?? []).some((c) => c.id === instanceId)) {
      warnings.push(`configuration ${configuration.name}: unknown component ${instanceId}`);
    } else if (!definitionIds.has(definitionId)) {
      warnings.push(`configuration ${configuration.name}: unknown definition ${definitionId}`);
    }
  }
  const suppressed = new Set(configuration.suppressedFeatureIds ?? []);
  return {
    warnings,
    document: {
      ...document,
      parameters: (document.parameters ?? []).map((parameter) =>
        configuration.parameterValues && parameter.name in configuration.parameterValues
          ? {
              ...parameter,
              value: configuration.parameterValues[parameter.name] ?? parameter.value,
              expression: undefined,
              unit: 'mm' as const,
            }
          : parameter,
      ),
      features: document.features.map((feature) =>
        feature.kind !== 'sketch' && suppressed.has(feature.id)
          ? { ...feature, suppressed: true }
          : feature,
      ),
      components: (document.components ?? []).map((instance) =>
        configuration.componentChoices?.[instance.id]
          ? { ...instance, definitionId: configuration.componentChoices[instance.id]! }
          : instance,
      ),
      bodyMaterialId: configuration.materialId ?? document.bodyMaterialId,
      bodyAppearanceId: configuration.appearanceId ?? document.bodyAppearanceId,
    },
  };
}
