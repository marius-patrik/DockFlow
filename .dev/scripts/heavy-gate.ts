/**
 * Heavy-command semaphore (.agents/requirements/autonomy.md): at most
 * DOCKFLOW_HEAVY_SLOTS (default 2) heavy commands — full typecheck,
 * build, e2e, mutation — run at once on this small VM. Editing/reading
 * is unlimited; simultaneous tsc/build is what freezes the stack.
 *
 * Usage: bun .dev/scripts/heavy-gate.ts [--timeout <sec>] -- <cmd...>
 * Example: bun .dev/scripts/heavy-gate.ts -- bun run typecheck
 *
 * Before taking a slot it also waits for system load/memory headroom
 * (.dev/scripts/load-aware.ts, PLAN row 12): two allowed heavy commands
 * must not start on a box already overloaded. The --timeout budget is
 * shared across the load wait and the slot wait. Load thresholds are
 * env-adjustable; DOCKFLOW_LOAD_GATE=0 disables the load check.
 * Overload past the budget exits 75, invalid load env exits 64 —
 * never run ungated.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { LoadThresholds } from './load-aware';
import { parseLoadThresholds } from './parse-load-thresholds';
import { waitForLoad } from './wait-for-load';

const lockRoot = process.env.DOCKFLOW_HEAVY_GATE_DIR ?? path.join(tmpdir(), 'dockflow-heavy-gate');
const slots = Math.max(1, Number(process.env.DOCKFLOW_HEAVY_SLOTS ?? 2));
const staleMs = 30 * 60_000;

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function tryAcquire(): string | null {
  mkdirSync(lockRoot, { recursive: true });
  for (let i = 0; i < slots; i++) {
    const dir = path.join(lockRoot, `slot-${i}`);
    try {
      mkdirSync(dir); // atomic: EEXIST means taken
      writeFileSync(
        path.join(dir, 'owner.json'),
        JSON.stringify({ pid: process.pid, startedAt: Date.now() }),
      );
      return dir;
    } catch {
      // Steal stale locks: owner dead or older than staleMs.
      try {
        const owner = JSON.parse(readFileSync(path.join(dir, 'owner.json'), 'utf8')) as {
          pid: number;
          startedAt: number;
        };
        if (!pidAlive(owner.pid) || Date.now() - owner.startedAt > staleMs) {
          rmSync(dir, { recursive: true, force: true });
          return tryAcquire();
        }
      } catch {
        /* owner file mid-write; treat as taken */
      }
    }
  }
  return null;
}

async function acquire(timeoutMs: number): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let announced = false;
  for (;;) {
    const dir = tryAcquire();
    if (dir) return dir;
    if (Date.now() > deadline) {
      console.error(`heavy-gate: no slot within ${timeoutMs / 1000}s (${slots} busy)`);
      process.exit(75); // EX_TEMPFAIL: retry later, do not run ungated
    }
    if (!announced) {
      console.error(`heavy-gate: waiting for a slot (${slots} heavy commands running)…`);
      announced = true;
    }
    await Bun.sleep(500);
  }
}

const argv = process.argv.slice(2);
let timeoutMs = 30 * 60_000;
// Bun strips a leading `--` before script argv, so accept both forms:
// heavy-gate.ts [--timeout N] [--] <cmd...>
const sep = argv.indexOf('--');
const flags =
  sep === -1
    ? argv.filter((a, i) => a === '--timeout' || argv[i - 1] === '--timeout')
    : argv.slice(0, sep);
const cmd =
  sep === -1
    ? argv.filter((a, i) => a !== '--timeout' && argv[i - 1] !== '--timeout')
    : argv.slice(sep + 1);
for (let i = 0; i < flags.length; i++) {
  if (flags[i] === '--timeout') timeoutMs = Number(flags[++i]) * 1000;
}
if (cmd.length === 0) {
  console.error('usage: heavy-gate.ts [--timeout <sec>] -- <cmd...>');
  process.exit(64);
}

if (!Number.isFinite(timeoutMs) || timeoutMs < 0) {
  console.error('usage: heavy-gate.ts [--timeout <sec>] -- <cmd...>');
  process.exit(64);
}
const deadline = Date.now() + timeoutMs;
let loadThresholds: LoadThresholds;
try {
  loadThresholds = parseLoadThresholds();
} catch (error) {
  console.error(`heavy-gate: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(64);
}
const load = await waitForLoad({
  timeoutMs: Math.max(0, deadline - Date.now()),
  thresholds: loadThresholds,
  onWait: (evaluation) =>
    console.error(`heavy-gate: waiting for load headroom — ${evaluation.reasons.join('; ')}`),
});
if (!load.ok) {
  console.error(
    `heavy-gate: still overloaded after ${timeoutMs / 1000}s (${load.evaluation.reasons.join('; ')})`,
  );
  process.exit(75); // EX_TEMPFAIL: retry later, do not run ungated
}
const lockDir = await acquire(Math.max(0, deadline - Date.now()));
try {
  const proc = Bun.spawn(cmd, { stdout: 'inherit', stderr: 'inherit', stdin: 'inherit' });
  const code = await proc.exited;
  process.exitCode = code;
} finally {
  if (existsSync(lockDir)) rmSync(lockDir, { recursive: true, force: true });
}
