import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { cleanInlineAssistReply } from '@dockflow/client/lib/inline-ai-assist/clean-inline-assist-reply';
import { inlineAssistPrompt } from '@dockflow/client/lib/inline-ai-assist/inline-assist-prompt';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { generateText } from 'ai';
import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { fetchGatewayModels } from './fetch-gateway-models';
import { resolveAiProvider } from './resolve-ai-provider';

/**
 * Inline AI assist (UX §18): one-shot rewrite of a long text field
 * through the same provider resolution as chat (account key or
 * LiteLLM gateway) —
 * the client's `agent.defaultModel`, else LITELLM_DEFAULT_MODEL.
 * No tools: the reply is replacement text for the field, nothing
 * else. Fail-closed: no model or a down gateway is a named error
 * the field explains inline, never a silent no-op.
 */
export const inlineAssistProcedure = protectedProcedure
  .input(
    z.object({
      action: z.enum(['improve', 'shorten', 'expand']),
      text: z.string().min(1).max(20_000),
      model: z.string().max(200).optional(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const resolved = await resolveAiProvider(ctx.session.user.id);
    const model =
      input.model?.trim() ||
      resolved.defaultModel ||
      process.env.LITELLM_DEFAULT_MODEL ||
      undefined;
    if (!model) {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'no-model: choose a model in Preferences → Agent first',
      });
    }
    const gateway = resolved.source === 'gateway' ? await fetchGatewayModels() : null;
    if (gateway?.gateway === 'down') {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: 'gateway-unreachable: the AI gateway is not reachable',
      });
    }
    const provider = createOpenAICompatible(
      omitUndefined({
        name: resolved.name,
        baseURL: resolved.baseURL,
        apiKey: resolved.apiKey,
      }),
    );
    const result = await generateText({
      model: provider(model),
      prompt: inlineAssistPrompt(input.action, input.text),
    });
    const suggestion = cleanInlineAssistReply(result.text);
    if (!suggestion) {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: 'empty-reply: the model returned no text',
      });
    }
    return { suggestion, model };
  });
