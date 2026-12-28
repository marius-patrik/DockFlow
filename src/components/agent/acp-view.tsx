/**
 * ACP agent conversation: acp.start spawns the agent, acp.prompt fires a
 * turn, session updates stream back over SSE. Updates render defensively —
 * known variants (message/thought chunks, tool calls, plan) get rich UI,
 * anything else becomes a JSON details block. The transcript persists to
 * the conversation as text/reasoning/acp-tool/acp-plan/acp-unknown parts.
 */

/** Split into declaration parts under ./acp-view/ so no single file is a god-file. */
export { AcpView } from './acp-view/part-02';
