import { faceContexts } from './face-contexts';
import type { GeometryEvaluation } from './geometry-evaluation';
import type {
  FieldContext,
  FieldValue,
  GeometryDomain,
  GeometryValue,
} from './geometry-node-catalogue';
import { instanceContexts } from './instance-contexts';
import { pointContexts } from './point-contexts';

export function spreadsheetOf(g: GeometryValue, cap = 200): GeometryEvaluation['spreadsheet'] {
  const rows = (domain: GeometryDomain, contexts: FieldContext[]) =>
    contexts.slice(0, cap).map((ctx) => {
      const row: Record<string, FieldValue> = {
        index: ctx.index,
        position: ctx.position,
      };
      for (const [name, attr] of Object.entries(g.attributes)) {
        if (attr.domain === domain && !name.startsWith('__')) {
          row[name] = (attr.values[ctx.index] ?? 0) as FieldValue;
        }
      }
      return row;
    });
  return {
    point: rows('point', pointContexts(g)),
    face: rows('face', faceContexts(g)),
    instance: rows('instance', instanceContexts(g)),
    attributeNames: Object.keys(g.attributes).filter((n) => !n.startsWith('__')),
  };
}
