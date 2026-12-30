import { evaluateField } from './evaluate-field';
import type { FieldContext } from './field-types';
import type { DocNode, FieldUpdateReport } from './field-update-types';
import { normalizeField } from './normalize-field';
import { parseFieldInstruction } from './parse-field-instruction';

/** Update every field in doc JSON; locked fields keep their result. */
export function updateAllFields(
  doc: unknown,
  context: FieldContext = {},
): { doc: unknown; report: FieldUpdateReport[] } {
  const clone = JSON.parse(JSON.stringify(doc ?? { type: 'doc', content: [] })) as DocNode;
  const ctx: FieldContext = {
    ...context,
    bookmarks: { ...(context.bookmarks ?? {}) },
    seqCounters: { ...(context.seqCounters ?? {}) },
  };
  const report: FieldUpdateReport[] = [];
  const walk = (node: DocNode) => {
    if (node.type === 'field') {
      const field = normalizeField(node.attrs);
      let after = field.result;
      if (!field.locked) {
        after = evaluateField(field.instruction, ctx);
        const parsed = parseFieldInstruction(field.instruction);
        const general = String(parsed.switches['*'] ?? '').toLowerCase();
        if (general === 'mergeformat' && field.result) {
          if (field.result === field.result.toUpperCase()) after = after.toUpperCase();
          else if (field.result === field.result.toLowerCase()) after = after.toLowerCase();
        }
      }
      node.attrs = {
        ...node.attrs,
        instruction: field.instruction,
        result: after,
        locked: field.locked,
      };
      report.push({
        instruction: field.instruction,
        before: field.result,
        after,
        locked: field.locked,
      });
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(clone);
  return { doc: clone, report };
}
