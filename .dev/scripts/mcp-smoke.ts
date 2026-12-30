import { InMemoryTransport } from '@modelcontextprotocol/server';
import { ackUiCommand } from '../../packages/server/src/mcp/ack-ui-command';
import { callDockflowTool } from '../../packages/server/src/mcp/call-tool';
import { classifyTool } from '../../packages/server/src/mcp/classify-tool';
import { ConfirmationGate } from '../../packages/server/src/mcp/confirmation-gate';
import { createDockflowMcpServer } from '../../packages/server/src/mcp/create-mcp-server';
import { enqueueUiCommand } from '../../packages/server/src/mcp/enqueue-ui-command';
import { getToolRegistry } from '../../packages/server/src/mcp/get-tool-registry';
import { pendingUiCommands } from '../../packages/server/src/mcp/pending-ui-commands';
import { searchTools } from '../../packages/server/src/mcp/search-tools';
import type { Context } from '../../packages/server/src/procedure';
import { appRouter } from '../../packages/server/src/trpc';

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failures++;
};

// Registry covers every procedure except mcp.* plumbing.
const tools = await getToolRegistry();
const procedures = Object.keys(
  (appRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
).filter((path) => !path.startsWith('mcp.'));
const toolPaths = new Set(tools.map((tool) => tool.path));
check(
  `registry covers all ${procedures.length} procedures`,
  procedures.every((path) => toolPaths.has(path)),
);
check('mcp.* excluded', ![...toolPaths].some((path) => path.startsWith('mcp.')));
check(
  'ui tools present',
  tools.some((tool) => tool.name === 'dockflow_ui_open_panel'),
);
check(
  'every tool schema is a zod object with _confirm',
  tools.every((tool) => '_confirm' in tool.inputSchema.shape),
);

// Classification.
check('query is read', classifyTool('files.list', 'query') === 'read');
check('mutation is write', classifyTool('files.write', 'mutation') === 'write');
check('delete is gated', classifyTool('files.delete', 'mutation') === 'gated');
check('keychain query is gated', classifyTool('keychain.list', 'query') === 'gated');
check(
  'merge PR is gated',
  classifyTool('integrations.githubMergePullRequest', 'mutation') === 'gated',
);
check('clipboard mutation is gated', classifyTool('clipboard.clear', 'mutation') === 'gated');

// Confirmation gate: bound, single-use, input-sensitive.
const gate = new ConfirmationGate();
const issued = gate.issue('u1', 'dockflow_x', 'summary', { a: 1 });
check('gate issues token', issued.confirmationRequired && issued.confirmToken.length > 0);
check('wrong input rejected', !gate.redeem('u1', 'dockflow_x', { a: 2 }, issued.confirmToken));
const issued2 = gate.issue('u1', 'dockflow_x', 'summary', { a: 1 });
check('identical call redeems', gate.redeem('u1', 'dockflow_x', { a: 1 }, issued2.confirmToken));
check('replay rejected', !gate.redeem('u1', 'dockflow_x', { a: 1 }, issued2.confirmToken));
const issued3 = gate.issue('u1', 'dockflow_x', 'summary', { a: 1 });
check('other user rejected', !gate.redeem('u2', 'dockflow_x', { a: 1 }, issued3.confirmToken));

// UI command queue.
const command = enqueueUiCommand('smoke-user', 'open-panel', 'git');
check(
  'ui command pending',
  pendingUiCommands('smoke-user').some((c) => c.id === command.id),
);
check('ui command ack', ackUiCommand('smoke-user', command.id, 'opened'));
check('ui command acked once', !ackUiCommand('smoke-user', command.id, 'opened'));

// Search.
check(
  'search finds git tools',
  (await searchTools('git status')).some((t) => t.path === 'git.status'),
);

// Gated call without confirmation executes nothing.
const ctx = {
  session: {
    user: { id: 'smoke-user', email: 'smoke@example.com', name: 'Smoke' },
    session: { id: 'smoke-session' },
  },
  headers: new Headers(),
} as unknown as Context;
const gated = await callDockflowTool(ctx, 'dockflow_clipboard_clear', { keepPinned: true });
// Fake smoke user has no host access (.agents/requirements/host-access.md), so
// either the confirmation challenge or the host-access refusal proves
// the gate executed nothing.
check(
  'gated call blocked without confirmation',
  !gated.ok && ('confirmation' in gated || gated.error.includes('Host access')),
);
const unknown = await callDockflowTool(ctx, 'dockflow_nope', {});
check('unknown tool errors', !unknown.ok && 'error' in unknown);

// Workspace-bound token (database.md §22): foreign-workspace and
// workspace-less calls are refused in callDockflowTool before any
// execution or membership lookup.
const boundCtx = {
  session: {
    user: { id: 'smoke-user', email: 'smoke@example.com', name: 'Smoke' },
    session: { id: 'mcp-token:smoke-token' },
    mcpScopes: ['read', 'write', 'delete'],
    mcpWorkspaceId: '11111111-1111-4111-8111-111111111111',
    mcpWorkspaceRole: 'admin',
  },
  headers: new Headers(),
} as unknown as Context;
const foreign = await callDockflowTool(boundCtx, 'dockflow_workspaces_members', {
  workspaceId: '22222222-2222-4222-8222-222222222222',
});
check(
  'bound token refused for another workspace',
  !foreign.ok && 'error' in foreign && foreign.error.includes('cannot access workspace'),
);
const unscoped = await callDockflowTool(boundCtx, 'dockflow_workspaces_list', {});
check(
  'bound token refused for workspace-less call',
  !unscoped.ok && 'error' in unscoped && unscoped.error.includes('names no workspace'),
);

// Full MCP round-trip over in-memory transport.
const server = await createDockflowMcpServer(ctx);
const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
await server.connect(serverTransport);
await clientTransport.start();
const responses = new Map<number, Record<string, unknown>>();
clientTransport.onmessage = (message) => {
  const msg = message as { id?: number; result?: Record<string, unknown> };
  if (typeof msg.id === 'number' && msg.result) responses.set(msg.id, msg.result);
};
const rpc = async (id: number, method: string, params: Record<string, unknown>) => {
  await clientTransport.send({ jsonrpc: '2.0', id, method, params } as never);
  for (let i = 0; i < 100 && !responses.has(id); i++) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return responses.get(id);
};
const init = await rpc(1, 'initialize', {
  protocolVersion: '2025-03-26',
  capabilities: {},
  clientInfo: { name: 'mcp-smoke', version: '0.0.1' },
});
check('initialize', Boolean(init?.serverInfo));
await clientTransport.send({ jsonrpc: '2.0', method: 'notifications/initialized' } as never);
const listed = await rpc(2, 'tools/list', {});
const listedTools = (listed?.tools as Array<{ name: string }> | undefined) ?? [];
check(`tools/list (${listedTools.length})`, listedTools.length === tools.length);
const called = await rpc(3, 'tools/call', { name: 'dockflow_ui_list_panels', arguments: {} });
check('tools/call ui_list_panels', JSON.stringify(called).includes('terminal'));
const read = await rpc(4, 'resources/read', { uri: 'dockflow://state/panels' });
check('resources/read panels', JSON.stringify(read).includes('keychain'));
const prompt = await rpc(5, 'prompts/get', {
  name: 'dockflow_assist',
  arguments: { goal: 'tidy the repo' },
});
check('prompts/get assist', JSON.stringify(prompt).includes('tidy the repo'));
await server.close();

console.log(failures === 0 ? 'mcp-smoke: all ok' : `mcp-smoke: ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
