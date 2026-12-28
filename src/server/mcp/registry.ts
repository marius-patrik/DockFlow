import { buildToolRegistry } from './build-tool-registry';
import type { McpToolDefinition } from './types';

/**
 * Lazy singleton: importing the app router here at module load would
 * cycle (trpc -> agent -> mcp agent-tools -> registry -> trpc), so the
 * registry builds on first use.
 */
let cached: McpToolDefinition[] | undefined;

export async function getToolRegistry(): Promise<McpToolDefinition[]> {
  if (!cached) {
    const { appRouter } = await import('../trpc');
    cached = buildToolRegistry(appRouter);
  }
  return cached;
}

export async function findTool(name: string): Promise<McpToolDefinition | undefined> {
  return (await getToolRegistry()).find((tool) => tool.name === name);
}

/** Keyword search over name/path/description, for Agent meta-tools. */
export async function searchTools(query: string, limit = 20): Promise<McpToolDefinition[]> {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const tools = await getToolRegistry();
  return tools
    .map((tool) => {
      const haystack = `${tool.name} ${tool.path} ${tool.description}`.toLowerCase();
      const score = terms.reduce((sum, term) => sum + (haystack.includes(term) ? 1 : 0), 0);
      return { tool, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
    .slice(0, limit)
    .map((entry) => entry.tool);
}
