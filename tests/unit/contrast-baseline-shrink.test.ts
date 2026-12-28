import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// UX §7 / TODO row 42: the contrast baseline only shrinks. Dockflow's own
// profile pairs (light muted-foreground, dark destructive) were fixed
// 2026-12-28, taking pinned failures 32 -> 18; remaining pins are
// exact-match brand profiles (claude/macos/vscode/windows primaries).
const baseline = readFileSync(
  path.join(import.meta.dir, '../../scripts/contrast-baseline.yaml'),
  'utf8',
);
const keys = [...baseline.matchAll(/^- key: (.+)$/gm)].map((m) => m[1]!);

describe('contrast baseline', () => {
  test('pinned failures at or below the 2026-12-28 shrink (18)', () => {
    expect(keys.length).toBeLessThanOrEqual(18);
  });

  test('no dockflow profile pair remains pinned', () => {
    expect(keys.filter((k) => k.startsWith('dockflow/'))).toEqual([]);
  });
});
