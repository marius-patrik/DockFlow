import { getToolRegistry } from './get-tool-registry';
import type { McpToolDefinition } from './types';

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
