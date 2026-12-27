import type { McpToolClass } from './types';

const DESTRUCTIVE =
  /(delete|remove|drop|truncate|purge|clear|revoke|disconnect|destroy|wipe|reset|forget|unlink|kill|terminate|mergepull|closeissue|closepull)/i;
const SECRET_PREFIXES = ['keychain.', 'githubAuth.'];

/**
 * Gate class for a procedure: queries read, mutations write, and
 * destructive or secret-touching procedures require the two-step
 * confirmation (docs/plans/mcp-app-api.md).
 */
export function classifyTool(path: string, type: 'query' | 'mutation'): McpToolClass {
  if (SECRET_PREFIXES.some((prefix) => path.startsWith(prefix))) return 'gated';
  if (type === 'query') return 'read';
  if (DESTRUCTIVE.test(path)) return 'gated';
  if (path.startsWith('clipboard.')) return 'gated';
  return 'write';
}
