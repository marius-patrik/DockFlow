/**
 * Chat backend: a LiteLLM gateway (OpenAI-compatible, default
 * http://127.0.0.1:4000/v1, see ops/litellm/config.yaml) behind
 * POST /api/chat, plus per-user conversation/message persistence.
 *
 * The gateway master key never leaves the server: the browser talks to
 * /api/chat and the `chat` tRPC router only.
 */

export { chatRouter } from './chat/chat-router';
export type { ConversationKind } from './chat/conversation-kind';
export { fetchGatewayModels } from './chat/fetch-gateway-models';
export type { GatewayModels } from './chat/gateway-models';
export { handleChatRequest } from './chat/handle-chat-request';
export { litellmBaseUrl } from './chat/litellm-base-url';
