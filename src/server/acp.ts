/**
 * ACP (Agent Client Protocol) client: spawns coding agents (Claude Code,
 * Codex, Gemini CLI, or the bundled mock) as stdio subprocesses and bridges
 * them to the Chat panel.
 *
 * Flow: acp.start spawns + initialize + session/new (cwd = project root).
 * acp.prompt fires session/prompt; everything the agent streams back is
 * pushed to SSE subscribers of GET /api/acp/events?sessionId= as JSON
 * events:
 *   {type:'update', update}            session/update notification payload
 *   {type:'permission', requestId, request}  session/request_permission
 *   {type:'done', stopReason}          prompt turn finished
 *   {type:'error', message}            prompt/agent failure
 * The UI answers permissions via acp.permission and ends the agent with
 * acp.stop. Events are buffered per session so a late SSE subscriber still
 * sees the current turn.
 *
 * Client capabilities offered to agents: fs read/write text file (project
 * root only, .env* refused — same rules as src/server/files.ts) and a basic
 * terminal (spawn with output capture, cwd inside the project root).
 * Agents only ever spawn on explicit user action, with an allowlisted env.
 */

// Split one-function-per-file into src/server/acp/ (code-quality slice,
// docs/CODE-QUALITY.md); this path remains the migration barrel
// re-exporting the same public API, so importers are untouched.
export { acpAgentPresets } from './acp/acp-agent-presets';
export { acpEventsResponse } from './acp/acp-events-response';
export { acpRouter } from './acp/acp-router';
export type { AcpAgentPreset, AcpEvent } from './acp/acp-types';
export { listAcpSessions } from './acp/list-acp-sessions';
export { promptAcpSession } from './acp/prompt-acp-session';
export { resolveAcpPermission } from './acp/resolve-acp-permission';
export { startAcpSession } from './acp/start-acp-session';
export { stopAcpSession } from './acp/stop-acp-session';
export { subscribeAcpEvents } from './acp/subscribe-acp-events';
