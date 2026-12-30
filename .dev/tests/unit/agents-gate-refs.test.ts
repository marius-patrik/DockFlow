import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

// Gates audit (PLAN row 2): mechanism where mechanical, judgement
// where semantic. The mechanical half of the rules in
// .agents/AGENTS.md is the gate/script file each rule names; when
// a gate is renamed or deleted, the rule silently loses its
// mechanism and the prose keeps claiming it. This gate checks the
// links: every `.dev/.../*.ts` path AGENTS.md names in backticks
// exists in the tree. Semantic rules stay judgement, per AGENTS.md
// itself; this test pins no wording, only that named mechanisms
// are real files.

const root = path.resolve(import.meta.dir, '../../..');

function gateRefs(): string[] {
  const agents = readFileSync(path.join(root, '.agents/AGENTS.md'), 'utf8');
  const refs = new Set<string>();
  for (const match of agents.matchAll(/`(\.dev\/[A-Za-z0-9_./-]+\.ts)`/g)) {
    if (match[1]) refs.add(match[1]);
  }
  return [...refs].sort();
}

describe('AGENTS.md gate references', () => {
  test('every gate/script file AGENTS.md names exists', () => {
    const refs = gateRefs();
    expect(refs.length).toBeGreaterThan(0);
    const missing = refs.filter((ref) => !existsSync(path.join(root, ref)));
    expect(missing).toEqual([]);
  });

  test('the extraction finds the verify entry point and unit gates', () => {
    const refs = gateRefs();
    expect(refs).toContain('.dev/scripts/verify.ts');
    expect(refs.some((ref) => ref.startsWith('.dev/tests/unit/'))).toBe(true);
  });
});
