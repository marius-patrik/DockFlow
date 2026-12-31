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
