import { z } from 'zod';
import { hostProcedure, t } from '../procedure';
import { resolveWorkspacePath } from '../workspace-path';
import { fileUriToPath, relativeToRoot } from './file-uri';
import { languageServerStatuses, restartLanguageServer, sessionForPath } from './host';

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
    range?: LspRange;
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
    const location = entry.location as { uri?: string; range?: LspRange } | undefined;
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

export const lspRouter = t.router({
  servers: hostProcedure.query(async ({ ctx }) => ({
    servers: await languageServerStatuses(ctx.session.user.id),
  })),

  restart: hostProcedure
    .input(z.object({ serverId: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      await restartLanguageServer(ctx.session.user.id, input.serverId);
      return { servers: await languageServerStatuses(ctx.session.user.id) };
    }),

  diagnostics: hostProcedure
    .input(
      z.object({
        path: pathInput.optional(),
        severity: z.enum(['error', 'warning', 'all']).default('all'),
      }),
    )
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      // Without a path, report the active workspace's TypeScript
      // session cache (the only slice-1 server).
      const { session, workspaceRoot } = await sessionForPath(
        userId,
        input.path ? checkedPath(input.path) : 'index.ts',
      );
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
    .input(z.object({ query: z.string().max(200) }))
    .query(async ({ ctx, input }) => {
      const { session, workspaceRoot } = await sessionForPath(ctx.session.user.id, 'index.ts');
      await session.ensureStarted();
      const result = await session.request('workspace/symbol', { query: input.query });
      return compactSymbols(workspaceRoot, result);
    }),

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
});
