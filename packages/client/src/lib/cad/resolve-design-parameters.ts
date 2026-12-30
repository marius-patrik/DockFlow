import type { CadDesign, CadParameterUnit } from '../cad-types';
import { cadExpressionDependencies } from './cad-expression-dependencies';
import { evaluateCadExpression } from './evaluate-cad-expression';

/** Canonical conversion: length units to mm, deg/unitless identity. */
export const CAD_UNIT_TO_CANONICAL: Record<CadParameterUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  deg: 1,
  unitless: 1,
};

/**
 * Resolve design parameters and feature field expressions before the
 * kernel recomputes (.agents/notes/plans/fusion360-editor.md § Parameters,
 * parity §9). Parameters resolve in dependency order — an expression
 * may reference parameters declared before or after it — and a
 * circular reference is a named error listing the cycle. A literal
 * value converts from its unit to mm; an expression evaluates in
 * canonical units. Then every feature `expressions` entry overwrites
 * its numeric field (tuple fields use `size.0`-style paths). The
 * stored document keeps expressions; only the recompute copy resolves.
 */
export function resolveDesignParameters(document: CadDesign): CadDesign {
  const byName = new Map<string, NonNullable<CadDesign['parameters']>[number]>();
  for (const parameter of document.parameters ?? []) {
    if (byName.has(parameter.name)) {
      throw new Error(`duplicate CAD parameter ${parameter.name}`);
    }
    byName.set(parameter.name, parameter);
  }
  const values = new Map<string, number>();
  const visiting: string[] = [];
  const resolveOne = (name: string): number => {
    const cached = values.get(name);
    if (cached !== undefined) return cached;
    const parameter = byName.get(name);
    if (!parameter) throw new Error(`unknown CAD parameter ${name}`);
    const cycleAt = visiting.indexOf(name);
    if (cycleAt >= 0) {
      throw new Error(
        `circular CAD parameter reference: ${[...visiting.slice(cycleAt), name].join(' -> ')}`,
      );
    }
    visiting.push(name);
    try {
      let value: number;
      if (parameter.expression) {
        for (const dependency of cadExpressionDependencies(parameter.expression)) {
          if (byName.has(dependency)) resolveOne(dependency);
        }
        value = evaluateCadExpression(parameter.expression, values);
      } else {
        value = parameter.value * CAD_UNIT_TO_CANONICAL[parameter.unit ?? 'mm'];
      }
      values.set(name, value);
      return value;
    } finally {
      visiting.pop();
    }
  };
  for (const name of byName.keys()) resolveOne(name);

  const resolveFeatures = (input: CadDesign['features']) =>
    input.map((feature) => {
      if (feature.kind === 'sketch' || !feature.expressions) return feature;
      const resolved = { ...feature } as Record<string, unknown>;
      for (const [field, expression] of Object.entries(feature.expressions)) {
        const value = evaluateCadExpression(expression, values);
        const [head = '', index] = field.split('.');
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
