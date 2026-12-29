/**
 * Agent backend: a LiteLLM gateway (OpenAI-compatible, default
 * http://127.0.0.1:4000/v1, see .dev/ops/litellm/config.yaml) behind
 * POST /api/agent, plus per-user conversation/message persistence.
 *
 * The gateway master key never leaves the server: the browser talks to
 * /api/agent and the `agent` tRPC router only.
 */

export { agentRouter } from './agent/agent-router';
export { fetchGatewayModels } from './agent/fetch-gateway-models';
export { handleAgentRequest } from './agent/handle-agent-request';
