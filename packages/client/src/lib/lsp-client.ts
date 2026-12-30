import { onEndpointTeardown } from '@/lib/remote-servers/on-endpoint-teardown';

// built-in workers remain the fallback; lsp.install adds it.
export const LSP_LANGUAGES: Record<string, string> = {
  typescript: 'typescript',
  typescriptreact: 'typescript',
  javascript: 'typescript',
  javascriptreact: 'typescript',
  json: 'json',
  jsonc: 'json',
  html: 'html',
  css: 'css',
  scss: 'css',
  less: 'css',
  python: 'pyright',
  rust: 'rust-analyzer',
  go: 'gopls',
  c: 'clangd',
  cpp: 'clangd',
  yaml: 'yaml',
  toml: 'taplo',
  shellscript: 'bash',
  markdown: 'marksman',
};

export const clients = new Map<string, Promise<boolean>>();

export const sockets = new Map<string, WebSocket>();

export const connectedServers = new Set<string>();

// to the old server's filesystem and must never answer for the new one.
onEndpointTeardown(() => {
  for (const socket of sockets.values()) socket.close();
  sockets.clear();
  clients.clear();
  connectedServers.clear();
});
