import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { getAuth } from '../get-auth';
import type { Context } from '../procedure';
import { resolveRequestId, withRequestIdHeader } from '../request-id';
import { createDockflowMcpServer } from './create-mcp-server';
import { ownerSessionForBearer } from './owner-session-for-bearer';

/**
 * POST /api/mcp — Streamable HTTP MCP endpoint. Auth is the Better
 * Auth session cookie (human) or DOCKFLOW_MCP_TOKEN bearer (headless
 * agents, owner account). Unauthenticated = 401 before MCP handling.
 */
export async function handleMcpRequest(request: Request): Promise<Response> {
  // One correlation id per request (database.md §21): it rides the
  // context into audit/outbox rows, names this request in logs and
  // echoes on the response header, including the 401 below.
  const requestId = resolveRequestId(request.headers.get('x-request-id'));
  const session =
    (await getAuth().api.getSession({ headers: request.headers })) ??
    (await ownerSessionForBearer(request));
  if (!session) {
    return withRequestIdHeader(
      Response.json(
        { error: 'unauthorized', message: 'Sign in or present DOCKFLOW_MCP_TOKEN bearer' },
        {
          status: 401,
          headers: {
            // OAuth discovery for MCP clients (database.md §22).
            'www-authenticate': `Bearer resource_metadata="${new URL(request.url).origin}/.well-known/oauth-protected-resource"`,
          },
        },
      ),
      requestId,
    );
  }
  const ctx: Context = { session, headers: request.headers, requestId };
  const handler = createMcpHandler(() => createDockflowMcpServer(ctx), {
    maxRequestBodySize: 64 * 1024 * 1024,
    onerror: (error) => console.error(`MCP error request_id=${requestId}:`, error),
  });
  try {
    return withRequestIdHeader(await handler.fetch(request), requestId);
  } finally {
    void handler.close().catch((error: unknown) => {
      ignoreCaughtError(
        'handler in http',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}
