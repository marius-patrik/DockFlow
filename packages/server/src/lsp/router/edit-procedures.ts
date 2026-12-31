import { z } from 'zod';
import { hostProcedure } from '../../procedure';
import { fileUriToPath } from '../file-uri-to-path';
import { relativeToRoot } from '../relative-to-root';
import { sessionForPath } from '../session-for-path';
import { summariseWorkspaceEdit } from '../summarise-workspace-edit';
import type { WorkspaceEditLike } from '../workspace-edit';
import { checkedPath } from './checked-path';
import { type CodeActionLike, fetchCodeActions } from './fetch-code-actions';
import { pathInput, positionInput, RESULT_CAP, rangeInput } from './router-inputs';

export const editProcedures = {
  rename: hostProcedure
    .input(
      positionInput.extend({
        newName: z.string().min(1).max(200),
        apply: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const relPath = checkedPath(input.path);
      const { session, workspaceRoot } = await sessionForPath(ctx.session.user.id, relPath);
      const doc = await session.openDocumentFromDisk(relPath, 'agent');
      const edit = await session.request<WorkspaceEditLike | null>('textDocument/rename', {
        textDocument: { uri: doc.uri },
        position: { line: input.line, character: input.character },
        newName: input.newName,
      });
      const summary = summariseWorkspaceEdit(edit, (uri) => {
        const abs = fileUriToPath(uri);
        return abs ? (relativeToRoot(workspaceRoot, abs) ?? abs) : uri;
      });
      if (!input.apply || !edit) return { applied: false, ...summary };
      const result = await session.applyWorkspaceEdit({
        edit,
        label: `Rename to ${input.newName}`,
      });
      return { ...result, ...summary };
    }),

  codeActions: hostProcedure
    .input(
      z.object({
        path: pathInput,
        range: rangeInput.optional(),
        only: z.array(z.string().max(100)).max(20).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const actions = await fetchCodeActions(ctx.session.user.id, input);
      return {
        total: actions.length,
        actions: actions.slice(0, RESULT_CAP).map((action, index) => ({
          index,
          title: action.title,
          kind: action.kind ?? undefined,
          isPreferred: action.isPreferred ?? undefined,
          disabled: action.disabled?.reason ?? undefined,
        })),
      };
    }),

  applyCodeAction: hostProcedure
    .input(
      z.object({
        path: pathInput,
        range: rangeInput.optional(),
        only: z.array(z.string().max(100)).max(20).optional(),
        index: z.number().int().min(0).max(1000).optional(),
        title: z.string().min(1).max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const relPath = checkedPath(input.path);
      const { session, workspaceRoot } = await sessionForPath(ctx.session.user.id, relPath);
      const actions = await fetchCodeActions(ctx.session.user.id, input);
      const action =
        input.title !== undefined
          ? actions.find((entry) => entry.title === input.title)
          : actions[input.index ?? 0];
      if (!action) return { applied: false, failureReason: 'Code action not found' };
      let resolved = action;
      if (!resolved.edit && !resolved.command) {
        resolved = await session.request<CodeActionLike>('codeAction/resolve', action);
      }
      let applied = true;
      let failureReason: string | undefined;
      if (resolved.edit) {
        const result = await session.applyWorkspaceEdit({
          edit: resolved.edit,
          label: resolved.title,
        });
        applied = result.applied;
        failureReason = result.failureReason;
      }
      if (applied && resolved.command) {
        await session.request('workspace/executeCommand', {
          command: resolved.command.command,
          arguments: resolved.command.arguments ?? [],
        });
      }
      const summary = summariseWorkspaceEdit(resolved.edit, (uri) => {
        const abs = fileUriToPath(uri);
        return abs ? (relativeToRoot(workspaceRoot, abs) ?? abs) : uri;
      });
      return { applied, failureReason, title: resolved.title, kind: resolved.kind, ...summary };
    }),

  format: hostProcedure
    .input(
      z.object({
        path: pathInput,
        range: rangeInput.optional(),
        tabSize: z.number().int().min(1).max(16).default(2),
        insertSpaces: z.boolean().default(true),
        apply: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const relPath = checkedPath(input.path);
      const { session, workspaceRoot } = await sessionForPath(ctx.session.user.id, relPath);
      const doc = await session.openDocumentFromDisk(relPath, 'agent');
      const options = { tabSize: input.tabSize, insertSpaces: input.insertSpaces };
      const edits = input.range
        ? await session.request<unknown>('textDocument/rangeFormatting', {
            textDocument: { uri: doc.uri },
            range: input.range,
            options,
          })
        : await session.request<unknown>('textDocument/formatting', {
            textDocument: { uri: doc.uri },
            options,
          });
      const list = Array.isArray(edits) ? edits : [];
      if (!input.apply || list.length === 0) {
        return { applied: false, edits: list.length, path: relPath };
      }
      const result = await session.applyWorkspaceEdit({
        edit: { changes: { [doc.uri]: list as never[] } },
        label: `Format ${relPath}`,
      });
      void workspaceRoot;
      return { ...result, edits: list.length, path: relPath };
    }),
};
