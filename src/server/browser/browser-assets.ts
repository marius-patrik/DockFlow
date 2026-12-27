import path from 'node:path';
import { WORKSPACE_ROOT } from './workspace-root';

export const ASSET_FILES: Record<string, { file: string; type: string }> = {
  'scramjet.js': {
    file: 'node_modules/@mercuryworkshop/scramjet/dist/scramjet.js',
    type: 'text/javascript; charset=utf-8',
  },
  'scramjet.wasm': {
    file: 'node_modules/@mercuryworkshop/scramjet/dist/scramjet.wasm',
    type: 'application/wasm',
  },
  'eruda.js': { file: 'node_modules/eruda/eruda.js', type: 'text/javascript; charset=utf-8' },
};

export function browserAssetPaths(): { name: string; path: string }[] {
  return Object.entries(ASSET_FILES).map(([name, asset]) => ({
    name,
    path: path.join(WORKSPACE_ROOT, asset.file),
  }));
}
