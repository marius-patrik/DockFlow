import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { checkableFiles } from '../../scripts/checkable-files';
import { planEditAllowed } from '../../scripts/plan-edit-allowed';
import { resolveBiome } from '../../scripts/resolve-biome';
import { shouldPreflight } from '../../scripts/should-preflight';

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
  test('push gate: only the checked-out branch, never on explicit skip', () => {
    const base = { branches: ['agent/x'], current: 'agent/x', skip: false };
    expect(shouldPreflight(base)).toBe(true);
    expect(shouldPreflight({ ...base, skip: true })).toBe(false);
    expect(shouldPreflight({ ...base, branches: ['agent/y'] })).toBe(false);
    expect(shouldPreflight({ ...base, branches: ['agent/x', 'agent/y'] })).toBe(false);
    expect(shouldPreflight({ branches: [], current: '', skip: false })).toBe(false);
  });
  test('PLAN edits are integrator-only; slices claim outside PLAN', () => {
    expect(planEditAllowed(['src/x.ts'], false)).toBe(true);
    expect(planEditAllowed([], false)).toBe(true);
    expect(planEditAllowed(['.agents/PLAN.md'], false)).toBe(false);
    expect(planEditAllowed(['PLAN.md', 'src/x.ts'], false)).toBe(false);
    expect(planEditAllowed(['.agents/PLAN.md'], true)).toBe(true);
    // Lookalike paths are ordinary files, not the canonical PLAN.
    expect(planEditAllowed(['docs/PLAN.md', '.agents/notes/PLAN.md'], false)).toBe(true);
  });
});
