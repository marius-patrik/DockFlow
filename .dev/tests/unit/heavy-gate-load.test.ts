import { describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ROOT = path.join(import.meta.dir, '..', '..', '..');
const HEAVY_GATE_DIR = 'DOCKFLOW_HEAVY_GATE_DIR';
const LOAD_GATE = 'DOCKFLOW_LOAD_GATE';
const LOAD_MAX_LOAD1 = 'DOCKFLOW_LOAD_MAX_LOAD1';
const LOAD_MIN_AVAILABLE_MEM_PCT = 'DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_PCT';
const LOAD_POLL_MS = 'DOCKFLOW_LOAD_POLL_MS';

async function runGate(env: Record<string, string>, timeoutSec = 1) {
  const proc = Bun.spawn(
    [
      'bun',
      '.dev/scripts/heavy-gate.ts',
      '--timeout',
      String(timeoutSec),
      '--',
      'bun',
      '-e',
      'console.log("ran")',
    ],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        [HEAVY_GATE_DIR]: mkdtempSync(path.join(tmpdir(), 'heavy-gate-test-')),
        ...env,
      },
      stdout: 'pipe',
      stderr: 'pipe',
    },
  );
  const [code, stdout, stderr] = await Promise.all([
    proc.exited,
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  return { code, stdout, stderr };
}

describe('heavy-gate load wiring (row 12)', () => {
  test('overloaded box: exits 75 and never runs the command', async () => {
    // Load ceiling 0 + memory floor above any real value: overloaded
    // regardless of the host's current load.
    const r = await runGate({
      [LOAD_MAX_LOAD1]: '0',
      [LOAD_MIN_AVAILABLE_MEM_PCT]: '101',
      [LOAD_POLL_MS]: '50',
    });
    expect(r.code).toBe(75);
    expect(r.stdout).not.toContain('ran');
    expect(r.stderr).toContain('overloaded');
  });

  test('DOCKFLOW_LOAD_GATE=0 disables the load check and runs', async () => {
    const r = await runGate({
      [LOAD_GATE]: '0',
      [LOAD_MAX_LOAD1]: '0',
      [LOAD_MIN_AVAILABLE_MEM_PCT]: '101',
    });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('ran');
  });

  test('invalid load env fails closed with exit 64', async () => {
    const r = await runGate({ [LOAD_MAX_LOAD1]: 'lots' });
    expect(r.code).toBe(64);
    expect(r.stdout).not.toContain('ran');
    expect(r.stderr).toContain('DOCKFLOW_LOAD_MAX_LOAD1');
  });
});
