import { createMcpHandler } from '@modelcontextprotocol/server';
import { getAuth } from '../auth';
import type { Context } from '../procedure';
import { createDockflowMcpServer } from './create-mcp-server';
import { ownerSessionForBearer } from './owner-session';

/**
 * POST /api/mcp — Streamable HTTP MCP endpoint. Auth is the Better
 * Auth session cookie (human) or DOCKFLOW_MCP_TOKEN bearer (headless
 * agents, owner account). Unauthenticated = 401 before MCP handling.
 */
export async function handleMcpRequest(request: Request): Promise<Response> {
  const session =
    (await getAuth().api.getSession({ headers: request.headers })) ??
    (await ownerSessionForBearer(request));
  if (!session) {
    return Response.json(
      { error: 'unauthorized', message: 'Sign in or present DOCKFLOW_MCP_TOKEN bearer' },
      { status: 401 },
    );
  }
  const ctx: Context = { session, headers: request.headers };
  const handler = createMcpHandler(() => createDockflowMcpServer(ctx), {
    maxRequestBodySize: 64 * 1024 * 1024,
    onerror: (error) => console.error('MCP error:', error),
  });
  try {
    return await handler.fetch(request);
  } finally {
    void handler.close().catch(() => undefined);
  }
}
