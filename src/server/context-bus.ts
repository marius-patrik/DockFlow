import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { chatMessages, conversations } from '../db/schema';
import {
  type ContextItem,
  capContextItems,
  isSensitiveContextItem,
  makeContextItem,
  renderContextItems,
} from '../lib/context-bus-core';
import { promptAcpSession, startAcpSession } from './acp';
import { activeRepoRoot } from './active-repo';
import { filterEnvFileDiffSections, gitForUser, runGit } from './git';
import { isPercyOwner, sendPercyMessage } from './percy';
import { hostProcedure, protectedProcedure, requireDb, t } from './procedure';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

/**
 * Context bus server side (docs/plans/context-bus.md §1, §4): validation,
 * @mention hydration, canonical rendering, server-owned capture (diff,
 * file/folder, page text passed through), and the single `context.send`
 * entry dispatching to Percy / ACP. Chat streaming stays on POST
 * /api/chat; `context.prepare` validates+hydrates+renders for that path.
 */

export const contextItemInput = z.object({
  id: z.string().min(1).max(100),
  kind: z.enum([
    'selection',
    'file',
    'diff',
    'terminal',
    'db-result',
    'db-schema',
    'page',
    'issue',
    'pull-request',
    'image',
    'text',
  ]),
  label: z.string().min(1).max(300),
  source: z.object({ panelId: z.string().max(100), targetType: z.string().max(100) }),
  ref: z
    .object({
      path: z.string().max(1000).optional(),
      range: z
        .object({ startLine: z.number().int().min(0), endLine: z.number().int().min(0) })
        .optional(),
      url: z.string().max(4000).optional(),
      repo: z.object({ owner: z.string().max(200), name: z.string().max(200) }).optional(),
      number: z.number().int().optional(),
      commit: z.string().max(100).optional(),
    })
    .optional(),
  body: z.string().max(512 * 1024),
  language: z.string().max(50).optional(),
  truncated: z.object({ originalBytes: z.number().int(), keptBytes: z.number().int() }).optional(),
  capturedAt: z.string().max(64),
});

const itemsInput = z.array(contextItemInput).max(32);

/** Hydrate empty-body file @mentions from the workspace; enforce rules. */
export async function prepareContextItems(
  userId: string,
  items: ContextItem[],
): Promise<{ items: ContextItem[]; rendered: string }> {
  const root = await activeRepoRoot(userId);
  const prepared: ContextItem[] = [];
  for (const item of items) {
    if (isSensitiveContextItem(item)) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: `sensitive-source: ${item.label} cannot be sent as context`,
      });
    }
    if (item.kind === 'file' && !item.body && item.ref?.path) {
      const { abs, rel } = resolveWorkspacePath(item.ref.path, root);
      await assertWorkspacePathAllowed(abs, { root });
      const info = await stat(abs).catch(() => null);
      if (!info?.isFile()) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `File not found: ${rel}` });
      }
      const body = await readFile(abs, 'utf8');
      prepared.push({ ...item, body, language: item.language ?? languageOf(rel) });
    } else {
      prepared.push(item);
    }
  }
  const capped = capContextItems(prepared);
  return { items: capped, rendered: renderContextItems(capped) };
}

function languageOf(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'tsx',
    js: 'javascript',
    jsx: 'jsx',
    md: 'markdown',
    json: 'json',
    py: 'python',
    rs: 'rust',
    sql: 'sql',
    sh: 'bash',
    css: 'css',
    html: 'html',
  };
  return map[ext] ?? ext;
}

async function ownedConversation(userId: string, id: number) {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
    .limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: `Conversation ${id} not found` });
  return row;
}

async function appendUserMessage(
  conversationId: number,
  message: string,
  rendered: string,
  items: ContextItem[],
): Promise<number> {
  const db = requireDb();
  const text = rendered ? `${message}\n\n${rendered}` : message;
  const [row] = await db
    .insert(chatMessages)
    .values({
      conversationId,
      role: 'user',
      parts: [
        { type: 'text', text },
        { type: 'data-context', data: { items } },
      ],
    })
    .returning({ id: chatMessages.id });
  if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, conversationId));
  return row.id;
}

export const contextRouter = t.router({
  /** Validate + hydrate + render for the streaming chat path. */
  prepare: protectedProcedure
    .input(z.object({ items: itemsInput }))
    .mutation(async ({ ctx, input }) =>
      prepareContextItems(ctx.session.user.id, input.items as ContextItem[]),
    ),

  /** Server-owned capture: diff / file / folder tree. */
  capture: hostProcedure
    .input(
      z.object({
        kind: z.enum(['diff', 'file', 'folder', 'branch-diff']),
        base: z.string().trim().min(1).max(255).optional(),
        path: z.string().max(1000).optional(),
        staged: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }): Promise<{ items: ContextItem[] }> => {
      const userId = ctx.session.user.id;
      if (input.kind === 'diff' || input.kind === 'branch-diff') {
        const { git, root } = await gitForUser(userId);
        const args: string[] = [];
        if (input.kind === 'branch-diff') {
          const base = (input.base ?? 'main').replace(/[^A-Za-z0-9._/-]/g, '');
          args.push(`${base}...HEAD`);
        } else {
          if (input.staged) args.push('--cached');
          if (input.path) args.push('--', input.path);
        }
        const diff = filterEnvFileDiffSections(await runGit(() => git.diff(args)), root);
        const files = (diff.match(/^diff --git /gm) ?? []).length;
        return {
          items: capContextItems([
            makeContextItem({
              kind: 'diff',
              label:
                input.kind === 'branch-diff'
                  ? `branch diff vs ${input.base ?? 'main'}: ${files} file${files === 1 ? '' : 's'}`
                  : input.path
                    ? `diff: ${input.path}`
                    : `diff: ${files} file${files === 1 ? '' : 's'}${input.staged ? ' (staged)' : ''}`,
              source: { panelId: 'git', targetType: 'git-change' },
              ref: input.path ? { path: input.path } : undefined,
              body: diff || '(no changes)',
              language: 'diff',
            }),
          ]),
        };
      }
      const root = await activeRepoRoot(userId);
      const rel = input.path ?? '';
      const { abs } = resolveWorkspacePath(rel || '.', root);
      await assertWorkspacePathAllowed(abs, { root });
      if (input.kind === 'file') {
        const item = makeContextItem({
          kind: 'file',
          label: path.basename(rel),
          source: { panelId: 'files', targetType: 'file' },
          ref: { path: rel },
          body: '',
          language: languageOf(rel),
        });
        const prepared = await prepareContextItems(userId, [item]);
        return { items: prepared.items };
      }
      const entries = await readdir(abs, { withFileTypes: true }).catch(() => []);
      const listing = entries
        .filter((entry) => entry.name !== 'node_modules' && entry.name !== '.git')
        .slice(0, 500)
        .map(
          (entry) =>
            `${entry.isDirectory() ? 'dir ' : 'file'} ${rel ? `${rel}/` : ''}${entry.name}`,
        )
        .join('\n');
      return {
        items: capContextItems([
          makeContextItem({
            kind: 'file',
            label: `folder: ${rel || '.'} (${entries.length} entries)`,
            source: { panelId: 'files', targetType: 'folder' },
            ref: { path: rel },
            body: listing,
          }),
        ]),
      };
    }),

  /** @mention file search (path substring over a bounded walk). */
  mentions: protectedProcedure
    .input(z.object({ query: z.string().max(200) }))
    .query(async ({ ctx, input }) => {
      const root = await activeRepoRoot(ctx.session.user.id);
      const query = input.query.toLowerCase();
      const results: string[] = [];
      const walk = async (dir: string, rel: string, depth: number): Promise<void> => {
        if (depth > 6 || results.length >= 30) return;
        const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
        for (const entry of entries) {
          if (results.length >= 30) return;
          if (['node_modules', '.git', 'dist', 'data', '.postgres-data'].includes(entry.name)) {
            continue;
          }
          const childRel = rel ? `${rel}/${entry.name}` : entry.name;
          if (entry.isDirectory()) await walk(path.join(dir, entry.name), childRel, depth + 1);
          else if (!query || childRel.toLowerCase().includes(query)) results.push(childRel);
        }
      };
      await walk(root, '', 0);
      return { files: results };
    }),

  /** Single send entry for Percy / ACP destinations. */
  send: protectedProcedure
    .input(
      z.object({
        destination: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('percy'), conversationId: z.number().int().optional() }),
          z.object({
            kind: z.literal('acp'),
            conversationId: z.number().int().optional(),
            agentId: z.string().max(100).optional(),
            sessionId: z.string().max(200).optional(),
          }),
          z.object({
            kind: z.literal('chat'),
            conversationId: z.number().int().optional(),
            model: z.string().max(200).optional(),
          }),
        ]),
        message: z.string().max(100_000),
        items: itemsInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.session.user;
      const { items, rendered } = await prepareContextItems(user.id, input.items as ContextItem[]);
      const text = rendered ? `${input.message}\n\n${rendered}` : input.message;
      const db = requireDb();

      let conversationId = input.destination.conversationId;
      if (conversationId) {
        await ownedConversation(user.id, conversationId);
      } else {
        const kind = input.destination.kind;
        const [row] = await db
          .insert(conversations)
          .values({
            userId: user.id,
            title: kind === 'percy' ? 'Percy' : '',
            kind,
            agentId: kind === 'acp' ? (input.destination.agentId ?? null) : null,
            model: kind === 'chat' ? (input.destination.model ?? null) : null,
          })
          .returning({ id: conversations.id });
        if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        conversationId = row.id;
      }

      if (input.destination.kind === 'percy') {
        if (!(await isPercyOwner(user))) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'destination-unavailable: Percy bridge is owner-only',
          });
        }
        const messageId = await appendUserMessage(conversationId, input.message, rendered, items);
        const bridge = await sendPercyMessage(user, text, items);
        return { conversationId, messageId, bridgeId: bridge.id, rendered };
      }

      if (input.destination.kind === 'acp') {
        const messageId = await appendUserMessage(conversationId, input.message, rendered, items);
        let sessionId = input.destination.sessionId;
        if (!sessionId) {
          if (!input.destination.agentId) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'destination-unavailable: ACP agent required',
            });
          }
          const started = await startAcpSession({
            agentId: input.destination.agentId,
            conversationId,
            userId: user.id,
          });
          sessionId = started.sessionId;
        }
        promptAcpSession(sessionId, text, user.id);
        return { conversationId, messageId, sessionId, rendered };
      }

      // Chat: message persisted; the client streams the answer via
      // POST /api/chat (regenerate) so tokens render live.
      const messageId = await appendUserMessage(conversationId, input.message, rendered, items);
      return { conversationId, messageId, rendered };
    }),
});
