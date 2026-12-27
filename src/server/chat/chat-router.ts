import { protectedProcedure, t } from '../procedure';
import { conversationsRouter } from './conversation-procedures';
import { fetchGatewayModels } from './fetch-gateway-models';
import { messagesRouter } from './message-procedures';

export const chatRouter = t.router({
  models: protectedProcedure.query(() => fetchGatewayModels()),
  conversations: conversationsRouter,
  messages: messagesRouter,
});
