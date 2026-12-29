/**
 * Link safety class, mirroring the MCP `classifyTool` rules client-side
 * (packages/server/src/mcp/classify-tool.ts): destructive/secret is
 * gated, read verbs and ui navigation are read, everything else write.
 */
export type DeepLinkClass = 'read' | 'write' | 'gated';

const DESTRUCTIVE =
  /(delete|remove|drop|truncate|purge|clear|revoke|disconnect|destroy|wipe|reset|forget|unlink|kill|terminate|mergepull|closeissue|closepull)/i;
const READ_VERB = /^(get|list|search|read|open|show|view|fetch|count|check|resolve)/i;

export function classifyDeepLink(path: string): DeepLinkClass {
  if (path.startsWith('keychain.') || path.startsWith('githubAuth.')) return 'gated';
  if (path.startsWith('clipboard.')) return 'gated';
  if (DESTRUCTIVE.test(path)) return 'gated';
  if (path === 'ui.openPanel' || path === 'ui.openSettingsTab' || path === 'ui.openSettingsField') {
    return 'read';
  }
  if (path.startsWith('ui.')) return 'write';
  const leaf = path.split('.').at(-1) ?? path;
  if (READ_VERB.test(leaf)) return 'read';
  return 'write';
}
