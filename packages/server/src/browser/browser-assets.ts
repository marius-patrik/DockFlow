import { existsSync } from 'node:fs';
import path from 'node:path';
import { WORKSPACE_ROOT } from './workspace-root';

export const ASSET_FILES: Record<string, { file: string; type: string }> = {
  // Bundled build: the rewriter wasm is embedded and setWasm() runs
  // synchronously at load in every context (SW, proxied page, proxied
  // worker). The plain dist/scramjet.js requires a manual setWasm()
  // per context; only the SW did it, so page-side JS rewriting failed
  // with "rewriter wasm not found (was setWasm called?)".
  'scramjet.js': {
    file: 'node_modules/@mercuryworkshop/scramjet/dist/scramjet_bundled.js',
    type: 'text/javascript; charset=utf-8',
  },
  'scramjet.wasm': {
    file: 'node_modules/@mercuryworkshop/scramjet/dist/scramjet.wasm',
    type: 'application/wasm',
  },
  'eruda.js': { file: 'node_modules/eruda/eruda.js', type: 'text/javascript; charset=utf-8' },
};

/**
 * Asset deps are declared by the client package, so a workspace
 * install may place them under packages/client/node_modules instead
 * of hoisting to the root. Resolve whichever location exists.
 */
export function resolveAssetPath(file: string): string {
  const candidates = [
    path.join(WORKSPACE_ROOT, file),
    path.join(WORKSPACE_ROOT, 'packages/client', file),
    path.join(WORKSPACE_ROOT, 'packages/server', file),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0] ?? file;
}

export function browserAssetPaths(): { name: string; path: string }[] {
  return Object.entries(ASSET_FILES).map(([name, asset]) => ({
    name,
    path: resolveAssetPath(asset.file),
  }));
}
