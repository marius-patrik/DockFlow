/**
 * Mock ACP agent for testing Dockflow's ACP wiring without API keys.
 *
 * Speaks ACP v1 over stdio (ndjson JSON-RPC) using the official SDK's
 * AgentApp. On session/prompt it streams agent_message_chunk updates, a
 * tool_call + tool_call_update, asks the client for permission, reports the
 * outcome, and finishes with stopReason 'end_turn'.
 *
 * Run directly: bun run packages/server/src/acp/mock-agent.ts
 * (or pick "Mock agent (test)" in the Agent panel).
 */
import { randomUUID } from 'node:crypto';
import { Readable, Writable } from 'node:stream';
import { agent, methods, ndJsonStream, PROTOCOL_VERSION } from '@agentclientprotocol/sdk';

const app = agent({ name: 'dockflow-mock-agent' })
  .onRequest(methods.agent.initialize, () => ({
    protocolVersion: PROTOCOL_VERSION,
    agentCapabilities: {},
    agentInfo: { name: 'dockflow-mock-agent', version: '0.1.0' },
  }))
  .onRequest(methods.agent.session.new, () => ({
    sessionId: randomUUID(),
  }))
  .onNotification(methods.agent.session.cancel, () => {
    // Nothing in flight long enough to cancel; prompts finish immediately
    // once permission is answered.
  })
  .onRequest(methods.agent.session.prompt, async ({ params, client }) => {
    const { sessionId } = params;
    const text = params.prompt
      .filter((block) => block.type === 'text')
      .map((block) => (block.type === 'text' ? block.text : ''))
      .join(' ');

    const chunk = (chunkText: string) =>
      client.notify(methods.client.session.update, {
        sessionId,
        update: {
          sessionUpdate: 'agent_message_chunk',
          content: { type: 'text', text: chunkText },
        },
      });

    await chunk('Mock agent here. ');
    await chunk(`You said: "${text}". `);

    const toolCallId = 'mock-tool-1';
    await client.notify(methods.client.session.update, {
      sessionId,
      update: {
        sessionUpdate: 'tool_call',
        toolCallId,
        title: 'Mock tool call',
        kind: 'other',
        status: 'in_progress',
      },
    });

    const permission = await client.request(methods.client.session.requestPermission, {
      sessionId,
      toolCall: { toolCallId, title: 'Mock tool call', kind: 'other', status: 'pending' },
      options: [
        { optionId: 'allow-once', name: 'Allow once', kind: 'allow_once' },
        { optionId: 'reject-once', name: 'Reject', kind: 'reject_once' },
      ],
    });

    const allowed =
      permission.outcome.outcome === 'selected' && permission.outcome.optionId === 'allow-once';
    await client.notify(methods.client.session.update, {
      sessionId,
      update: {
        sessionUpdate: 'tool_call_update',
        toolCallId,
        status: allowed ? 'completed' : 'failed',
      },
    });
    await chunk(
      allowed
        ? 'Permission granted — mock tool ran successfully. Done.'
        : 'Permission denied — mock tool skipped. Done.',
    );

    return { stopReason: 'end_turn' as const };
  });

app.connect(
  ndJsonStream(
    Writable.toWeb(process.stdout) as unknown as WritableStream<Uint8Array>,
    Readable.toWeb(process.stdin) as unknown as ReadableStream<Uint8Array>,
  ),
);
