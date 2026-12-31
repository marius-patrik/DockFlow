import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { dedupeDiagnostics } from '../../scripts/dedupe-diagnostics';
import { shardConfig } from '../../scripts/shard-config';
import { AMBIENT, FULL_INCLUDE, SHARDS } from '../../scripts/typecheck';
import { uncoveredTypecheckWorkspaces, WORKSPACES } from '../../scripts/workspace-registry';

const root = path.resolve(import.meta.dir, '..', '..', '..');

describe('typecheck shards (same coverage as full tsc)', () => {
  test('shard roots partition tsconfig include, no overlap', () => {
    const roots = Object.values(SHARDS).flat();
    expect(new Set(roots).size).toBe(roots.length);
    for (const inc of FULL_INCLUDE) {
      if (inc === 'packages') continue; // partitioned below
      expect(roots).toContain(inc);
    }
    // Every packages/client/src/ entry (dir or TS file) is in exactly one shard, so
    // a new src area cannot silently escape typechecking.
    const srcRoots = roots
      .filter((r) => r.startsWith('packages/client/src/'))
      .map((r) => r.slice('packages/client/src/'.length));
    for (const entry of readdirSync(path.join(root, 'packages/client/src'))) {
      if (entry.endsWith('.css')) continue;
      expect(srcRoots.filter((r) => r === entry)).toHaveLength(1);
    }
    // Every workspace from the registry (root package.json) is
    // covered by a shard root, so a new workspace cannot silently
    // escape the local typecheck gate (issue #1730).
    expect(uncoveredTypecheckWorkspaces(WORKSPACES, SHARDS)).toEqual([]);
    expect(srcRoots).toHaveLength(
      readdirSync(path.join(root, 'packages/client/src')).filter((e) => !e.endsWith('.css')).length,
    );
  });
  test('tsconfig.json include matches FULL_INCLUDE (drift guard)', () => {
    const cfg = JSON.parse(readFileSync(path.join(root, 'tsconfig.json'), 'utf8')) as {
      include: string[];
    };
    expect(cfg.include).toEqual(FULL_INCLUDE);
  });
  test('shard configs extend base options, incremental, noEmit', () => {
    for (const name of Object.keys(SHARDS)) {
      const cfg = shardConfig(name) as {
        extends: string;
        compilerOptions: Record<string, unknown>;
        include: string[];
      };
      expect(cfg.extends).toBe('../../tsconfig.json');
      expect(cfg.compilerOptions.noEmit).toBe(true);
      expect(cfg.compilerOptions.incremental).toBe(true);
      expect(cfg.include).toEqual(
        [...new Set([...(SHARDS[name] ?? []), ...AMBIENT])].map((p) => `../../${p}`),
      );
    }
  });
  test('diagnostics dedupe across shards, non-errors kept', () => {
    const err = 'packages/client/src/lib/x.ts(1,1): error TS2322: nope';
    expect(dedupeDiagnostics([err, err, 'note', 'note'])).toEqual([err, 'note', 'note']);
  });
});
