import type { CadDesign } from '../cad-types';
import { evaluateCadExpression } from './evaluate-cad-expression';

/**
 * Resolve design parameters and feature field expressions before the
 * kernel recomputes (docs/plans/fusion360-editor.md § Parameters).
 * Parameters resolve in declaration order — an expression may reference
 * earlier parameters — then every feature `expressions` entry overwrites
 * its numeric field (tuple fields use `size.0`-style paths). The stored
 * document keeps expressions; only the recompute copy is resolved.
 */
export function resolveDesignParameters(document: CadDesign): CadDesign {
  const values = new Map<string, number>();
  for (const parameter of document.parameters ?? []) {
    if (values.has(parameter.name)) {
      throw new Error(`duplicate CAD parameter ${parameter.name}`);
    }
    values.set(
      parameter.name,
      parameter.expression ? evaluateCadExpression(parameter.expression, values) : parameter.value,
    );
  }
  const resolveFeatures = (input: CadDesign['features']) =>
    input.map((feature) => {
      if (feature.kind === 'sketch' || !feature.expressions) return feature;
      const resolved = { ...feature } as Record<string, unknown>;
      for (const [field, expression] of Object.entries(feature.expressions)) {
        const value = evaluateCadExpression(expression, values);
        const [head, index] = field.split('.');
        if (index === undefined) {
          resolved[head] = value;
        } else {
          const tuple = [...((resolved[head] as number[] | undefined) ?? [])];
          tuple[Number(index)] = value;
          resolved[head] = tuple;
        }
      }
      return resolved as unknown as typeof feature;
    });
  return {
    ...document,
    features: resolveFeatures(document.features),
    componentDefinitions: document.componentDefinitions?.map((definition) => ({
      ...definition,
      features: definition.features ? resolveFeatures(definition.features) : undefined,
    })),
  };
}
