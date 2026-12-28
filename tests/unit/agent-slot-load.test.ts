import { describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// TODO row 112: claiming a slot on an overloaded box is refused
// (exit 75) so new agents cannot push the live client into 504s.
// A 101% available-memory floor forces overload on any machine.
const SLOT_REPO = 'DOCKFLOW_SLOT_REPO';
const SLOT_STATE = 'DOCKFLOW_SLOT_STATE';
const LOAD_MEM_PCT = 'DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_PCT';
const ALLOW_OVER_LOAD = 'DOCKFLOW_ALLOW_OVER_LOAD';
const script = path.resolve(import.meta.dir, '../../scripts/agent-slot.ts');

function claim(env: Record<string, string>) {
  const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-slot-load-'));
  const state = path.join(dir, 'slots.json');
  const proc = Bun.spawnSync(['bun', script, 'claim', 'load-test', '--no-worktree'], {
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      ...process.env,
      [SLOT_REPO]: dir,
      [SLOT_STATE]: state,
      [LOAD_MEM_PCT]: '101',
      ...env,
    },
  });
  return { proc, state };
}

describe('agent-slot claim load gate', () => {
  test('overloaded claim refused with exit 75, no slot saved', () => {
    const { proc, state } = claim({});
    expect(proc.exitCode).toBe(75);
    expect(proc.stderr.toString()).toContain('overloaded, claim refused');
    expect(existsSync(state)).toBe(false);
  });

  test('explicit override claims anyway', () => {
    const { proc, state } = claim({ [ALLOW_OVER_LOAD]: '1' });
    expect(proc.exitCode).toBe(0);
    expect(existsSync(state)).toBe(true);
  });
});
