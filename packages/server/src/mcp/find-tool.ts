import { getToolRegistry } from './get-tool-registry';
import type { McpToolDefinition } from './types';

export async function findTool(name: string): Promise<McpToolDefinition | undefined> {
  return (await getToolRegistry()).find((tool) => tool.name === name);
}
