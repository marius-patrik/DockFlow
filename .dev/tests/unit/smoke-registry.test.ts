import { describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { smokeRegistry, smokesInLane } from '../../scripts/smoke-registry';

const repoRoot = path.resolve(import.meta.dir, '../../..');

/** A fixture checkout root holding the given .dev/scripts files. */
function fixtureRoot(scripts: string[]): string {
  const root = mkdtempSync(path.join(tmpdir(), 'dockflow-smoke-registry-'));
  const dir = path.join(root, '.dev', 'scripts');
  mkdirSync(dir, { recursive: true });
  for (const name of scripts) writeFileSync(path.join(dir, name), '');
  return root;
}

describe('smokeRegistry', () => {
  test('membership derives from the glob, overrides carry the deltas', () => {
    const root = fixtureRoot([
      'alpha-smoke.ts',
      'beta-smoke.ts',
      'client-smoke.ts',
      'backup-drill.ts',
      'helper.ts',
      'client-smoke-plan.ts',
    ]);
    try {
      const entries = smokeRegistry(root);
      expect(entries.map((e) => e.name)).toEqual([
        'alpha-smoke.ts',
        'backup-drill.ts',
        'beta-smoke.ts',
        'client-smoke.ts',
      ]);
      const byName = new Map(entries.map((e) => [e.name, e]));
      // Defaults: smoke lane, no extra needs, standard timeout.
      expect(byName.get('alpha-smoke.ts')).toEqual({
        name: 'alpha-smoke.ts',
        path: '.dev/scripts/alpha-smoke.ts',
        lane: 'smoke',
        needs: [],
        timeoutMs: 300_000,
      });
      // The two overrides: headless browser smoke, manual drill.
      expect(byName.get('client-smoke.ts')?.lane).toBe('headless');
      expect(byName.get('client-smoke.ts')?.needs).toEqual(['browser', 'dev-server']);
      expect(byName.get('client-smoke.ts')?.timeoutMs).toBe(1_200_000);
      expect(byName.get('backup-drill.ts')?.lane).toBe('manual');
      expect(byName.get('backup-drill.ts')?.needs).toEqual(['postgres-toolchain']);
      expect(smokesInLane('smoke', root).map((e) => e.name)).toEqual([
        'alpha-smoke.ts',
        'beta-smoke.ts',
      ]);
      expect(smokesInLane('headless', root).map((e) => e.name)).toEqual(['client-smoke.ts']);
      expect(smokesInLane('manual', root).map((e) => e.name)).toEqual(['backup-drill.ts']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test('a stale override fails closed instead of silently dropping a smoke', () => {
    const root = fixtureRoot(['alpha-smoke.ts', 'client-smoke.ts']);
    try {
      expect(() => smokeRegistry(root)).toThrow('backup-drill.ts');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test('the real suite: every *-smoke.ts file is a member, lanes partition it', () => {
    const entries = smokeRegistry(repoRoot);
    const onDisk = readdirSync(path.join(repoRoot, '.dev', 'scripts'))
      .filter((name) => name.endsWith('-smoke.ts'))
      .sort();
    const names = entries.map((e) => e.name);
    // Glob members plus the one manual member outside the glob.
    expect(names.filter((name) => name.endsWith('-smoke.ts'))).toEqual(onDisk);
    expect(names).toContain('backup-drill.ts');
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual([...names].sort());
    for (const entry of entries) {
      expect(entry.path).toBe(`.dev/scripts/${entry.name}`);
      expect(existsSync(path.join(repoRoot, entry.path))).toBe(true);
      expect(entry.timeoutMs).toBeGreaterThan(0);
    }
    const lanes = (['smoke', 'headless', 'manual'] as const).flatMap((lane) =>
      smokesInLane(lane, repoRoot),
    );
    expect(lanes.map((e) => e.name).sort()).toEqual(names);
    expect(smokesInLane('headless', repoRoot).map((e) => e.name)).toEqual(['client-smoke.ts']);
    expect(smokesInLane('manual', repoRoot).map((e) => e.name)).toEqual(['backup-drill.ts']);
  });
});
