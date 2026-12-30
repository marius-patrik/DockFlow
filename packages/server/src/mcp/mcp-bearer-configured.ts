export function mcpBearerConfigured(): boolean {
  return Boolean(process.env.DOCKFLOW_MCP_TOKEN);
}
