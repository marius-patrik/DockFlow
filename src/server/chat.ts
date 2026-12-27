import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { TRPCError } from '@trpc/server';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type Conversation, chatMessages, conversations } from '../db/schema';
import { omitUndefined } from '../lib/omit-undefined';
import { jsonValueWithinBytes } from './bounded-json';
import { fetchUpstream } from './fetch-upstream';
import { DOCKFLOW_CHAT_SYSTEM_NOTE, dockflowChatTools } from './mcp/chat-tools';
import { type Context, protectedProcedure, requireDb, t } from './procedure';
import { readBodyWithCap } from './read-body-with-cap';

/**
 * Chat backend: a LiteLLM gateway (OpenAI-compatible, default
 * http://127.0.0.1:4000/v1, see ops/litellm/config.yaml) behind
 * POST /api/chat, plus per-user conversation/message persistence.
 *
 * The gateway master key never leaves the server: the browser talks to
 * /api/chat and the `chat` tRPC router only.
 */

export function litellmBaseUrl(): string {
  return (process.env.LITELLM_BASE_URL ?? 'http://127.0.0.1:4000/v1').replace(/\/+$/, '');
}

function gatewayHeaders(): Record<string, string> {
  const key = process.env.LITELLM_MASTER_KEY;
  return key ? { authorization: `Bearer ${key}` } : {};
}

export interface GatewayModels {
  gateway: 'up' | 'down';
  models: string[];
}

/** Proxy GET <gateway>/models; never throws, reports 'down' instead. */
export async function fetchGatewayModels(timeoutMs = 3000): Promise<GatewayModels> {
  try {
    // Loopback gateway: explicit allowLoopback policy, master key
    // stripped if a redirect leaves the gateway origin, body capped.
    const result = await fetchUpstream(`${litellmBaseUrl()}/models`, {
      headers: Object.entries(gatewayHeaders()),
      policy: { allowPrivateNetwork: true, allowLoopback: true },
      maxBytes: 4 * 1024 * 1024,
      timeoutMs,
    });
    if (result.status < 200 || result.status >= 300) return { gateway: 'down', models: [] };
    const data = JSON.parse(Buffer.from(result.body).toString('utf8')) as {
      data?: Array<{ id?: unknown | undefined }> | undefined;
    };
    const models = (data.data ?? [])
      .map((entry) => entry.id)
      .filter((id): id is string => typeof id === 'string');
    return { gateway: 'up', models };
  } catch {
    return { gateway: 'down', models: [] };
  }
}

interface ChatRequestBody {
  messages: UIMessage[];
  model?: string;
  system?: string;
  temperature?: number;
  conversationId?: number;
}

/**
 * POST /api/chat handler (session already verified by the caller in
 * index.ts). Streams an AI SDK UI message stream for useChat.
 *
 * Errors are JSON: 400 {error:'no-model'} when no model was given and none
 * is configured (conversation model / LITELLM_DEFAULT_MODEL), 502
 * {error:'gateway-unreachable', message} when the LiteLLM gateway cannot be
 * reached at all.
 */
export async function handleChatRequest(request: Request, ctx: Context): Promise<Response> {
  const userId = ctx.session?.user.id ?? '';
  let body: ChatRequestBody;
  try {
    const bytes = await readBodyWithCap(request.body, 32 * 1024 * 1024);
    body = JSON.parse(Buffer.from(bytes).toString('utf8')) as ChatRequestBody;
  } catch {
    return Response.json({ error: 'invalid-json' }, { status: 400 });
  }
  if (!Array.isArray(body.messages)) {
    return Response.json({ error: 'invalid-messages' }, { status: 400 });
  }

  let model = typeof body.model === 'string' && body.model ? body.model : undefined;
  if (!model && typeof body.conversationId === 'number') {
    // Fall back to the model stored on the (owned) conversation. Best
    // effort: a missing table/row just means "no model configured".
    try {
      const db = requireDb();
      const [row] = await db
        .select({ model: conversations.model })
        .from(conversations)
        .where(and(eq(conversations.id, body.conversationId), eq(conversations.userId, userId)))
        .limit(1);
      model = row?.model ?? undefined;
    } catch {
      model = undefined;
    }
  }
  model ??= process.env.LITELLM_DEFAULT_MODEL || undefined;
  if (!model) {
    return Response.json(
      {
        error: 'no-model',
        message: 'No model specified and none configured (set LITELLM_DEFAULT_MODEL)',
      },
      { status: 400 },
    );
  }

  // Preflight so an unreachable gateway is a clean JSON 502 instead of a
  // broken UI stream. A reachable gateway that rejects the model/key still
  // surfaces through the stream's error part.
  const gateway = await fetchGatewayModels();
  if (gateway.gateway === 'down') {
    return Response.json(
      {
        error: 'gateway-unreachable',
        message: `LiteLLM gateway at ${litellmBaseUrl()} is unreachable; is dockflow-litellm running?`,
      },
      { status: 502 },
    );
  }

  const provider = createOpenAICompatible(
    omitUndefined({
      name: 'litellm',
      baseURL: litellmBaseUrl(),
      apiKey: process.env.LITELLM_MASTER_KEY,
    }),
  );

  const result = streamText(
    omitUndefined({
      model: provider(model),
      system: [
        typeof body.system === 'string' && body.system ? body.system : undefined,
        DOCKFLOW_CHAT_SYSTEM_NOTE,
      ]
        .filter(Boolean)
        .join('\n\n'),
      temperature: typeof body.temperature === 'number' ? body.temperature : undefined,
      messages: await convertToModelMessages(body.messages),
      // Entire app API as tools, same registry/gates as MCP
      // (docs/plans/mcp-app-api.md).
      tools: dockflowChatTools(ctx),
      stopWhen: stepCountIs(8),
      abortSignal: request.signal,
      onError: ({ error }: { error: unknown }) => {
        console.error('Chat stream error:', error);
      },
    }),
  );

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Surface the real gateway/provider error (missing key, unknown
      // model, ...) instead of the SDK's masked "An error occurred.".
      onError: (error) => (error instanceof Error ? error.message : String(error)).slice(0, 500),
    }),
  });
}

// ---------------------------------------------------------------------------
// Conversation / message persistence (tRPC `chat` router)
// ---------------------------------------------------------------------------

export type ConversationKind = 'chat' | 'acp' | 'percy';

function serializeConversation(row: Conversation) {
  return {
    id: row.id,
    title: row.title,
    model: row.model,
    kind: row.kind as ConversationKind,
    agentId: row.agentId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function ownedConversation(userId: string, id: number): Promise<Conversation> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)))
    .limit(1);
  if (!row) {
    throw new TRPCError({ code: 'NOT_FOUND', message: `Conversation ${id} not found` });
  }
  return row;
}

/** First text part of a UIMessage parts array, for auto-titling. */
function firstText(parts: unknown): string {
  if (!Array.isArray(parts)) return '';
  for (const part of parts) {
    if (
      part &&
      typeof part === 'object' &&
      (part as { type?: unknown | undefined }).type === 'text' &&
      typeof (part as { text?: unknown | undefined }).text === 'string'
    ) {
      return ((part as { text: string }).text ?? '').trim();
    }
  }
  return '';
}

function autoTitle(parts: unknown): string {
  const text = firstText(parts).replace(/\s+/g, ' ');
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

/** Touch updatedAt, auto-titling from `parts` when the title is still empty. */
async function touchConversation(
  conversation: Conversation,
  role: string,
  parts: unknown,
): Promise<void> {
  const db = requireDb();
  const title = !conversation.title && role === 'user' ? autoTitle(parts) : conversation.title;
  await db
    .update(conversations)
    .set({ updatedAt: new Date(), title })
    .where(eq(conversations.id, conversation.id));
}

const roleInput = z.string().min(1).max(32);
const partsInput = z.array(jsonValueWithinBytes(16 * 1024 * 1024)).max(1000);

export const chatRouter = t.router({
  models: protectedProcedure.query(() => fetchGatewayModels()),

  conversations: t.router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(conversations)
        .where(eq(conversations.userId, ctx.session.user.id))
        .orderBy(desc(conversations.updatedAt), desc(conversations.id));
      return rows.map(serializeConversation);
    }),

    create: protectedProcedure
      .input(
        z
          .object({
            title: z.string().max(200).optional(),
            model: z.string().max(200).nullable().optional(),
            kind: z.enum(['chat', 'acp', 'percy']).optional(),
            agentId: z.string().max(100).nullable().optional(),
          })
          .optional(),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const [row] = await db
          .insert(conversations)
          .values({
            userId: ctx.session.user.id,
            title: input?.title ?? '',
            model: input?.model ?? null,
            kind: input?.kind ?? 'chat',
            agentId: input?.agentId ?? null,
          })
          .returning();
        if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        return serializeConversation(row);
      }),

    rename: protectedProcedure
      .input(z.object({ id: z.number().int(), title: z.string().max(200) }))
      .mutation(async ({ ctx, input }) => {
        await ownedConversation(ctx.session.user.id, input.id);
        const db = requireDb();
        const [row] = await db
          .update(conversations)
          .set({ title: input.title, updatedAt: new Date() })
          .where(eq(conversations.id, input.id))
          .returning();
        if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
        return serializeConversation(row);
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number().int() }))
      .mutation(async ({ ctx, input }) => {
        await ownedConversation(ctx.session.user.id, input.id);
        const db = requireDb();
        await db.delete(conversations).where(eq(conversations.id, input.id));
        return { id: input.id };
      }),
  }),

  messages: t.router({
    list: protectedProcedure
      .input(z.object({ conversationId: z.number().int() }))
      .query(async ({ ctx, input }) => {
        await ownedConversation(ctx.session.user.id, input.conversationId);
        const db = requireDb();
        const rows = await db
          .select()
          .from(chatMessages)
          .where(eq(chatMessages.conversationId, input.conversationId))
          .orderBy(asc(chatMessages.id));
        return rows.map((row) => ({
          id: row.id,
          role: row.role,
          parts: row.parts as unknown,
          createdAt: row.createdAt.toISOString(),
        }));
      }),

    append: protectedProcedure
      .input(
        z.object({
          conversationId: z.number().int(),
          role: roleInput,
          parts: partsInput,
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const conversation = await ownedConversation(ctx.session.user.id, input.conversationId);
        const db = requireDb();
        const [row] = await db
          .insert(chatMessages)
          .values({
            conversationId: input.conversationId,
            role: input.role,
            parts: input.parts ?? [],
          })
          .returning({ id: chatMessages.id });
        if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        await touchConversation(conversation, input.role, input.parts);
        return { id: row.id };
      }),

    /** Replace the whole message list (edit / regenerate sync from the UI). */
    replace: protectedProcedure
      .input(
        z.object({
          conversationId: z.number().int(),
          messages: z.array(z.object({ role: roleInput, parts: partsInput })).max(1000),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const conversation = await ownedConversation(ctx.session.user.id, input.conversationId);
        const db = requireDb();
        await db.transaction(async (tx) => {
          await tx
            .delete(chatMessages)
            .where(eq(chatMessages.conversationId, input.conversationId));
          if (input.messages.length > 0) {
            await tx.insert(chatMessages).values(
              input.messages.map((message) => ({
                conversationId: input.conversationId,
                role: message.role,
                parts: message.parts ?? [],
              })),
            );
          }
        });
        const firstUser = input.messages.find((message) => message.role === 'user');
        await touchConversation(conversation, firstUser ? 'user' : '', firstUser?.parts);
        return { count: input.messages.length };
      }),
  }),
});
