import { hostProcedure } from '../../procedure';
import { positionTool } from './position-tool';
import { positionInput, RESULT_CAP } from './router-inputs';

export const completionProcedures = {
  completion: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { result } = await positionTool(ctx.session.user.id, 'textDocument/completion', input, {
      context: { triggerKind: 1 },
    });
    const list = (result as { items?: unknown[] } | unknown[] | null) ?? [];
    const items = Array.isArray(list) ? list : (list.items ?? []);
    return {
      total: items.length,
      items: items.slice(0, RESULT_CAP).map((entry) => {
        const item = entry as Record<string, unknown>;
        return {
          label: item.label,
          kind: item.kind,
          detail: item.detail ?? undefined,
          insertText: item.insertText ?? undefined,
        };
      }),
    };
  }),

  prepareRename: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { result } = await positionTool(ctx.session.user.id, 'textDocument/prepareRename', input);
    return result ?? { range: null };
  }),
};
