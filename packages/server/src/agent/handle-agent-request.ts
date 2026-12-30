import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { conversations } from '@dockflow/client/db/schema';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  toUIMessageStream,
} from 'ai';
import { and, eq } from 'drizzle-orm';
import { DOCKFLOW_AGENT_SYSTEM_NOTE, dockflowAgentTools } from '../mcp/agent-tools';
import type { Context } from '../procedure';
import { readBodyWithCap } from '../read-body-with-cap';
import { requireDb } from '../require-db';
import { agentMessageMetadata } from './agent-message-metadata';
import type { AgentRequestBody } from './agent-request-body';
import { fetchGatewayModels } from './fetch-gateway-models';
import { litellmBaseUrl } from './litellm-base-url';
import { resolveAiProvider } from './resolve-ai-provider';

/**
 * POST /api/agent handler (session already verified by the caller in
 * index.ts). Streams an AI SDK UI message stream for useAgent.
 *
 * Errors are JSON: 400 {error:'no-model'} when no model was given and none
 * is configured (conversation model / LITELLM_DEFAULT_MODEL), 502
 * {error:'gateway-unreachable', message} when the LiteLLM gateway cannot be
 * reached at all.
 */
export async function handleAgentRequest(request: Request, ctx: Context): Promise<Response> {
  const userId = ctx.session?.user.id ?? '';
  let body: AgentRequestBody;
  try {
    const bytes = await readBodyWithCap(request.body, 32 * 1024 * 1024);
    body = JSON.parse(Buffer.from(bytes).toString('utf8')) as AgentRequestBody;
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
    } catch (error) {
      ignoreCaughtError(
        'handle agent request',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      model = undefined;
    }
  }
  // The account's own provider key (Keychain service keys) wins over
  // the host gateway; its default model fills in before the env one.
  const resolved = await resolveAiProvider(userId);
  model ??= resolved.defaultModel ?? process.env.LITELLM_DEFAULT_MODEL ?? undefined;
  if (!model) {
    return Response.json(
      {
        error: 'no-model',
        message:
          'No model specified and none configured (choose a model, or set a default with your AI provider key in Keychain → Service keys)',
      },
      { status: 400 },
    );
  }

  // Preflight so an unreachable gateway is a clean JSON 502 instead of a
  // broken UI stream. A reachable gateway that rejects the model/key still
  // surfaces through the stream's error part.
  const gateway = resolved.source === 'gateway' ? await fetchGatewayModels() : null;
  if (gateway?.gateway === 'down') {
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
      name: resolved.name,
      baseURL: resolved.baseURL,
      apiKey: resolved.apiKey,
    }),
  );

  const result = streamText(
    omitUndefined({
      model: provider(model),
      system: [
        typeof body.system === 'string' && body.system ? body.system : undefined,
        DOCKFLOW_AGENT_SYSTEM_NOTE,
      ]
        .filter(Boolean)
        .join('\n\n'),
      temperature: typeof body.temperature === 'number' ? body.temperature : undefined,
      messages: await convertToModelMessages(body.messages),
      // Entire app API as tools, same registry/gates as MCP
      // (.agents/notes/plans/mcp-app-api.md).
      tools: dockflowAgentTools(ctx),
      stopWhen: stepCountIs(8),
      abortSignal: request.signal,
      onError: ({ error }: { error: unknown }) => {
        console.error(`Agent stream error request_id=${ctx.requestId ?? 'unknown'}:`, error);
      },
    }),
  );

  // Cost, when the gateway reports one, rides provider metadata on
  // finish-step parts; total usage lands on the finish part.
  let providerMetadata: unknown;
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      messageMetadata: ({ part }) => {
        if (part.type === 'finish-step') {
          providerMetadata = part.providerMetadata ?? providerMetadata;
          return undefined;
        }
        if (part.type !== 'finish') return undefined;
        return agentMessageMetadata({
          model,
          totalUsage: part.totalUsage,
          providerMetadata,
        });
      },
      // Surface the real gateway/provider error (missing key, unknown
      // model, ...) instead of the SDK's masked "An error occurred.".
      onError: (error) => (error instanceof Error ? error.message : String(error)).slice(0, 500),
    }),
  });
}
