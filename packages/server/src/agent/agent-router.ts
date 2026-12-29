import { protectedProcedure, t } from '../procedure';
import { conversationsRouter } from './conversation-procedures';
import { fetchGatewayModels } from './fetch-gateway-models';
import { inlineAssistProcedure } from './inline-assist-procedure';
import { messagesRouter } from './message-procedures';

export const agentRouter = t.router({
  models: protectedProcedure.query(() => fetchGatewayModels()),
  inlineAssist: inlineAssistProcedure,
  conversations: conversationsRouter,
  messages: messagesRouter,
});
