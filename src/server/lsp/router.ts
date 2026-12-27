import { z } from 'zod';
import { hostProcedure, t } from '../procedure';
import { resolveWorkspacePath } from '../workspace-path';
import { fileUriToPath, relativeToRoot } from './file-uri';
import {
  installServer,
  languageServerStatuses,
  restartLanguageServer,
  sessionById,
  sessionForPath,
  stopLanguageServer,
} from './host';
import { summariseWorkspaceEdit, type WorkspaceEditLike } from './workspace-edit';

/**
 * lsp.* — language intelligence for agents, auto-projected as MCP
 * tools (ADR-0028). Same host sessions, buffers and host-access gate
 * as the editor. Results are compact: workspace-relative paths,
 * 0-based positions, capped lists with totals.
 */

const pathInput = z.string().min(1).max(1024);
const positionInput = z.object({
  path: pathInput,
  line: z.number().int().min(0).max(1_000_000),
  character: z.number().int().min(0).max(100_000),
});
const RESULT_CAP = 100;

function checkedPath(relPath: string): string {
  // Rejects absolute/escaping/env/internal paths before any LSP use.
  return resolveWorkspacePath(relPath).rel;
}

interface LspRange {
  start: { line: number; character: number };
  end: { line: number; character: number };
}

function compactLocation(workspaceRoot: string, raw: unknown): unknown {
  const loc = raw as {
    uri?: string;
    targetUri?: string;
    range?: LspRange | undefined;
    targetRange?: LspRange;
    targetSelectionRange?: LspRange;
  };
  const uri = loc.targetUri ?? loc.uri ?? '';
  const abs = fileUriToPath(uri);
  return {
    path: abs ? (relativeToRoot(workspaceRoot, abs) ?? abs) : uri,
    range: loc.targetSelectionRange ?? loc.range ?? loc.targetRange ?? null,
  };
}

function compactLocations(workspaceRoot: string, raw: unknown): unknown {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return {
    total: list.length,
    locations: list.slice(0, RESULT_CAP).map((entry) => compactLocation(workspaceRoot, entry)),
  };
}

function compactSymbols(workspaceRoot: string, raw: unknown): unknown {
  const list = Array.isArray(raw) ? raw : [];
  const walk = (entry: Record<string, unknown>): Record<string, unknown> => {
    const location = entry.location as { uri?: string; range?: LspRange | undefined } | undefined;
    return {
      name: entry.name,
      kind: entry.kind,
      detail: entry.detail ?? entry.containerName ?? undefined,
      range: entry.range ?? location?.range ?? null,
      selectionRange: entry.selectionRange ?? undefined,
      ...(location?.uri ? { path: compactLocation(workspaceRoot, location) } : {}),
      ...(Array.isArray(entry.children)
        ? { children: entry.children.map((child) => walk(child as Record<string, unknown>)) }
        : {}),
    };
  };
  return {
    total: list.length,
    symbols: list.slice(0, RESULT_CAP).map((entry) => walk(entry as Record<string, unknown>)),
  };
}

async function positionTool(
  userId: string,
  method: string,
  input: z.infer<typeof positionInput>,
  extra: Record<string, unknown> = {},
): Promise<{ workspaceRoot: string; result: unknown }> {
  const relPath = checkedPath(input.path);
  const { session, workspaceRoot } = await sessionForPath(userId, relPath);
  const result = await session.positionRequest(method, relPath, input.line, input.character, extra);
  return { workspaceRoot, result };
}

interface CodeActionLike {
  title: string;
  kind?: string | undefined;
  isPreferred?: boolean | undefined;
  disabled?: { reason: string } | undefined;
  edit?: WorkspaceEditLike | undefined;
  command?: { command: string; arguments?: unknown[] | undefined } | undefined;
}

async function fetchCodeActions(
  userId: string,
  input: {
    path: string;
    range?:
      | {
          start: { line: number; character: number };
          end: { line: number; character: number };
        }
      | undefined;
    only?: string[] | undefined;
  },
): Promise<CodeActionLike[]> {
  const relPath = checkedPath(input.path);
  const { session } = await sessionForPath(userId, relPath);
  const doc = await session.openDocumentFromDisk(relPath, 'agent');
  await session.refreshDiagnostics(doc);
  const range = input.range ?? {
    start: { line: 0, character: 0 },
    end: { line: 0, character: 0 },
  };
  const result = await session.request<unknown>('textDocument/codeAction', {
    textDocument: { uri: doc.uri },
    range,
    context: { diagnostics: session.cachedDiagnostics(doc.uri), only: input.only },
  });
  const list = Array.isArray(result) ? result : [];
  // Bare Commands normalise to actions carrying the command.
  return list.map((entry) => {
    const item = entry as CodeActionLike & { command?: string; arguments?: unknown[] };
    if (typeof item.command === 'string') {
      return { title: item.title, command: { command: item.command, arguments: item.arguments } };
    }
    return item;
  });
}

export const lspRouter = t.router({
  servers: hostProcedure.query(async ({ ctx }) => ({
    servers: await languageServerStatuses(ctx.session.user.id),
  })),

  install: hostProcedure
    .input(z.object({ serverId: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      const result = await installServer(ctx.session.user.id, input.serverId);
      return { ...result, servers: await languageServerStatuses(ctx.session.user.id) };
    }),

  restart: hostProcedure
    .input(z.object({ serverId: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      await restartLanguageServer(ctx.session.user.id, input.serverId);
      return { servers: await languageServerStatuses(ctx.session.user.id) };
    }),

  stop: hostProcedure
    .input(z.object({ serverId: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      await stopLanguageServer(ctx.session.user.id, input.serverId);
      return { servers: await languageServerStatuses(ctx.session.user.id) };
    }),

  diagnostics: hostProcedure
    .input(
      z.object({
        path: pathInput.optional(),
        serverId: z.string().min(1).max(64).optional(),
        severity: z.enum(['error', 'warning', 'all']).default('all'),
      }),
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      // Without a path, report one server's session cache
      // (serverId, defaulting to TypeScript).
      const { session, workspaceRoot } = input.path
        ? await sessionForPath(userId, checkedPath(input.path))
        : await sessionById(userId, input.serverId ?? 'typescript');
      const groups = await session.diagnosticsFor(input.path ? checkedPath(input.path) : undefined);
      const maxSeverity = input.severity === 'error' ? 1 : input.severity === 'warning' ? 2 : 4;
      let total = 0;
      const files = groups
        .map((group) => {
          const abs = fileUriToPath(group.uri);
          const items = group.items
            .filter((item) => (item.severity ?? 1) <= maxSeverity)
            .slice(0, RESULT_CAP)
            .map((item) => ({
              range: item.range,
              severity: item.severity ?? 1,
              message: typeof item.message === 'string' ? item.message : item.message.value,
              source: item.source ?? undefined,
              code: item.code === undefined ? undefined : String(item.code),
            }));
          total += items.length;
          return {
            path: abs ? (relativeToRoot(workspaceRoot, abs) ?? abs) : group.uri,
            diagnostics: items,
          };
        })
        .filter((group) => group.diagnostics.length > 0);
      return { total, files };
    }),

  hover: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { result } = await positionTool(ctx.session.user.id, 'textDocument/hover', input);
    return result ?? { contents: null };
  }),

  definition: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { workspaceRoot, result } = await positionTool(
      ctx.session.user.id,
      'textDocument/definition',
      input,
    );
    return compactLocations(workspaceRoot, result);
  }),

  typeDefinition: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { workspaceRoot, result } = await positionTool(
      ctx.session.user.id,
      'textDocument/typeDefinition',
      input,
    );
    return compactLocations(workspaceRoot, result);
  }),

  implementation: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { workspaceRoot, result } = await positionTool(
      ctx.session.user.id,
      'textDocument/implementation',
      input,
    );
    return compactLocations(workspaceRoot, result);
  }),

  references: hostProcedure
    .input(positionInput.extend({ includeDeclaration: z.boolean().default(true) }))
    .query(async ({ ctx, input }) => {
      const { workspaceRoot, result } = await positionTool(
        ctx.session.user.id,
        'textDocument/references',
        input,
        { context: { includeDeclaration: input.includeDeclaration } },
      );
      return compactLocations(workspaceRoot, result);
    }),

  symbols: hostProcedure.input(z.object({ path: pathInput })).query(async ({ ctx, input }) => {
    const relPath = checkedPath(input.path);
    const { session, workspaceRoot } = await sessionForPath(ctx.session.user.id, relPath);
    const doc = await session.openDocumentFromDisk(relPath, 'agent');
    const result = await session.request('textDocument/documentSymbol', {
      textDocument: { uri: doc.uri },
    });
    return compactSymbols(workspaceRoot, result);
  }),

  workspaceSymbols: hostProcedure
    .input(
      z.object({
        query: z.string().max(200),
        serverId: z.string().min(1).max(64).default('typescript'),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { session, workspaceRoot } = await sessionById(ctx.session.user.id, input.serverId);
      await session.ensureStarted();
      const result = await session.request('workspace/symbol', { query: input.query });
      return compactSymbols(workspaceRoot, result);
    }),

  completion: hostProcedure.input(positionInput).query(async ({ ctx, input }) => {
    const { result } = await positionTool(ctx.session.user.id, 'textDocument/completion', input, {
      context: { triggerKind: 1 },
    });
    const list = (result as { items?: unknown[] | undefined } | unknown[] | null) ?? [];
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
        range: z
          .object({
            start: z.object({ line: z.number().int().min(0), character: z.number().int().min(0) }),
            end: z.object({ line: z.number().int().min(0), character: z.number().int().min(0) }),
          })
          .optional(),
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
        range: z
          .object({
            start: z.object({ line: z.number().int().min(0), character: z.number().int().min(0) }),
            end: z.object({ line: z.number().int().min(0), character: z.number().int().min(0) }),
          })
          .optional(),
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
        range: z
          .object({
            start: z.object({ line: z.number().int().min(0), character: z.number().int().min(0) }),
            end: z.object({ line: z.number().int().min(0), character: z.number().int().min(0) }),
          })
          .optional(),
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
});
