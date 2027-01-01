import { resolveServerPort } from '../resolve-server-config';

/**
 * ACP consumption of the MCP server (.agents/requirements/mcp-app-api.md):
 * spawned agents get Dockflow itself as an MCP server when a bearer
 * token is configured (agents cannot use the browser session cookie).
 */
export function dockflowMcpServersForAcp(): Array<{
  type: 'http';
  name: string;
  url: string;
  headers: Array<{ name: string; value: string }>;
}> {
  const token = process.env.DOCKFLOW_MCP_TOKEN;
  if (!token) return [];
  const port = resolveServerPort(process.env);
  return [
    {
      type: 'http',
      name: 'dockflow',
      url: `http://127.0.0.1:${port}/api/mcp`,
      headers: [{ name: 'Authorization', value: `Bearer ${token}` }],
    },
  ];
}
