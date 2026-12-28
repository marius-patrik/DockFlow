import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { checkableFiles, resolveBiome } from '../../scripts/preflight';

describe('preflight', () => {
  test('checkable files are biome-checkable extensions only', () => {
    expect(checkableFiles(['a.ts', 'b.md', 'c.tsx', 'd.yaml', 'e.css'])).toEqual([
      'a.ts',
      'c.tsx',
      'e.css',
    ]);
  });
  test('biome resolves from worktree, then main checkout, then PATH', () => {
    const root = '/repo/wt';
    expect(resolveBiome(root, '/repo/.git', () => true)).toBe(
      path.join(root, 'node_modules', '.bin', 'biome'),
    );
    expect(resolveBiome(root, '/repo/.git', (p) => p.startsWith('/repo/node_modules'))).toBe(
      '/repo/node_modules/.bin/biome',
    );
    expect(resolveBiome(root, undefined, () => false)).toBe('biome');
  });
});
