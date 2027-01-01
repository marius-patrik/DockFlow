/**
 * Agent slot allocator (.agents/requirements/autonomy.md): one agent = one slot =
 * one worktree/branch/port-block/DB-schema/scratch-dir. Worktrees isolate
 * files only; slots isolate the rest. State: data/agent-slots.json
 * (DOCKFLOW_SLOT_STATE overrides, for tests; DOCKFLOW_SLOT_REPO
 * overrides the repo the worktrees belong to, also for tests).
 *
 * Usage:
 *   bun .dev/scripts/agent-slot.ts claim <task-slug> [--no-worktree]
 *     [--base <branch>]  stack on a parent branch instead of dev:
 *     the new branch starts at the parent tip and its PR bases on
 *     the parent (GitHub's native stacked PRs: base = parent branch)
 *     (worktree-by-default since autonomy phase 2: claim always
 *     creates the slot worktree/branch; --no-worktree is the
 *     explicit opt-out for read-only/docs slots only. Coordinators
 *     should use .dev/scripts/dispatch.ts, which also writes .slot.env.)
 *   bun .dev/scripts/agent-slot.ts release <slot> [--keep-worktree]
 *     (removes the slot worktree by default — git refuses a dirty
 *     tree, and the branch survives for merge-queue; a failed
 *     removal keeps the slot claimed instead of freeing a number
 *     whose stale worktree would poison the next claim.
 *     --remove-worktree is accepted as a no-op for old callers.)
 *   bun .dev/scripts/agent-slot.ts list
 *   bun .dev/scripts/agent-slot.ts gc
 *     (prunes git worktree registrations and drops slots whose
 *     worktree directory is gone; the branch, if any, survives)
 *
 * Stale-worktree rule: a slot number is only handed out when its
 * worktree path is absent, unregistered and its branch does not
 * exist. A released/killed agent's leftover tree therefore makes
 * claim skip that number (or fail, naming the stale slots) instead
 * of silently dispatching the next agent into the old checkout.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { evaluateLoad } from './evaluate-load';
import type { LoadEvaluation } from './load-aware';
import { parseLoadThresholds } from './parse-load-thresholds';
import { readLoadSample } from './read-load-sample';

const root = process.env.DOCKFLOW_SLOT_REPO ?? path.resolve(import.meta.dir, '../..');
const statePath = process.env.DOCKFLOW_SLOT_STATE ?? path.join(root, 'data', 'agent-slots.json');
const MAX_SLOTS = Number(process.env.DOCKFLOW_MAX_SLOTS ?? 16);

export interface Slot {
  slot: number;
  task: string;
  branch: string;
  worktree: string;
  devPort: number;
  apiPort: number;
  dbSchema: string;
  scratchDir: string;
  pid: number;
  claimedAt: string;
}

function load(): Slot[] {
  if (!existsSync(statePath)) return [];
  try {
    return JSON.parse(readFileSync(statePath, 'utf8')) as Slot[];
  } catch {
    return [];
  }
}

function save(slots: Slot[]): void {
  mkdirSync(path.dirname(statePath), { recursive: true });
  writeFileSync(statePath, `${JSON.stringify(slots, null, 2)}\n`);
}

/**
 * File lock via atomic mkdir; serialises claim/release across agents.
 * Claim creates the worktree inside the lock, so the wait budget is
 * generous and a lock abandoned by a killed process is stolen.
 */
async function withLock<T>(fn: () => T): Promise<T> {
  const lockDir = `${statePath}.lock`;
  mkdirSync(path.dirname(statePath), { recursive: true });
  const deadline = Date.now() + 120_000;
  for (;;) {
    try {
      mkdirSync(lockDir);
      break;
    } catch {
      try {
        if (Date.now() - statSync(lockDir).mtimeMs > 180_000) {
          rmSync(lockDir, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue; // lock vanished between mkdir and stat; retry
      }
      if (Date.now() > deadline) throw new Error('agent-slot: state lock timeout');
      await Bun.sleep(100);
    }
  }
  try {
    return fn();
  } finally {
    rmSync(lockDir, { recursive: true, force: true });
  }
}

export function slotFor(n: number, task: string): Slot {
  const slug = task
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return {
    slot: n,
    task,
    branch: `agent/slot-${n}-${slug}`,
    worktree: path.join(path.dirname(root), 'dockflow-wt', `slot-${n}`),
    devPort: 5300 + n * 20,
    apiPort: 5301 + n * 20,
    dbSchema: `dockflow_slot_${n}`,
    scratchDir: `/tmp/dockflow-slot-${n}`,
    pid: process.pid,
    claimedAt: new Date().toISOString(),
  };
}

function git(args: string[]): { ok: boolean; out: string; err: string } {
  const proc = Bun.spawnSync(['git', ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  return {
    ok: proc.exitCode === 0,
    out: proc.stdout.toString(),
    err: proc.stderr.toString(),
  };
}

/** Registered worktrees: absolute path -> branch (null when detached). */
function registeredWorktrees(): Map<string, string | null> {
  const map = new Map<string, string | null>();
  let current: string | null = null;
  for (const line of git(['worktree', 'list', '--porcelain']).out.split('\n')) {
    if (line.startsWith('worktree ')) {
      current = line.slice('worktree '.length);
      map.set(current, null);
    } else if (line.startsWith('branch ') && current) {
      map.set(current, line.slice('branch '.length).replace('refs/heads/', ''));
    }
  }
  return map;
}

function branchExists(branch: string): boolean {
  return git(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).ok;
}

/** Why this candidate cannot be handed out, or null when it is clean. */
function staleReason(slot: Slot, registered: Map<string, string | null>): string | null {
  if (existsSync(slot.worktree)) return `worktree ${slot.worktree} still exists`;
  if (registered.has(slot.worktree)) return `worktree ${slot.worktree} still registered`;
  if (branchExists(slot.branch)) return `branch ${slot.branch} already exists`;
  return null;
}

const [command, arg] = process.argv.slice(2);

if (command === 'claim') {
  if (!arg) throw new Error('usage: agent-slot claim <task-slug> [--no-worktree]');
  // Load management (TODO row 112): do not start another agent on an
  // overloaded box — that is what made the live client 504. Fail
  // closed with EX_TEMPFAIL (75, same as heavy-gate); coordinators
  // queue and retry. Explicit override for landing/cleanup work:
  // DOCKFLOW_ALLOW_OVER_LOAD=1 or --allow-over-load.
  if (!process.env.DOCKFLOW_ALLOW_OVER_LOAD && !process.argv.includes('--allow-over-load')) {
    let evaluation: LoadEvaluation;
    try {
      evaluation = evaluateLoad(readLoadSample(), parseLoadThresholds());
    } catch (error) {
      console.error(`agent-slot: ${error instanceof Error ? error.message : String(error)}`);
      process.exit(64);
    }
    if (!evaluation.ok) {
      console.error(
        `agent-slot: overloaded, claim refused — ${evaluation.reasons.join('; ')}. ` +
          'Queue and retry, or override with DOCKFLOW_ALLOW_OVER_LOAD=1.',
      );
      process.exit(75);
    }
  }
  const withWorktree = !process.argv.includes('--no-worktree');
  const baseAt = process.argv.indexOf('--base');
  const stackBase = baseAt >= 0 ? process.argv[baseAt + 1] : undefined;
  if (baseAt >= 0 && !stackBase) throw new Error('usage: agent-slot claim <task> --base <branch>');
  if (stackBase && !branchExists(stackBase) && !branchExists(`origin/${stackBase}`))
    throw new Error(`agent-slot: stack base ${stackBase} does not exist locally or on origin`);
  const slot = await withLock(() => {
    git(['worktree', 'prune']);
    const slots = load();
    const taken = new Set(slots.map((s) => s.slot));
    const registered = registeredWorktrees();
    const stale: string[] = [];
    for (let n = 1; n <= MAX_SLOTS; n++) {
      if (taken.has(n)) continue;
      const candidate = slotFor(n, arg);
      const reason = staleReason(candidate, registered);
      if (reason) {
        stale.push(`slot ${n}: ${reason}`);
        continue;
      }
      if (withWorktree) {
        // Branch model: slot worktrees branch off dev, or off a stack
        // parent with --base (dependent work: PR bases on the parent,
        // lands bottom-up). Main is release/promotion only. Fallback
        // to HEAD only where no dev exists yet (fresh clone / smoke).
        const startPoint = stackBase
          ? branchExists(stackBase)
            ? stackBase
            : `origin/${stackBase}`
          : branchExists('dev')
            ? 'dev'
            : undefined;
        const added = git([
          'worktree',
          'add',
          candidate.worktree,
          '-b',
          candidate.branch,
          ...(startPoint ? [startPoint] : []),
        ]);
        if (!added.ok) {
          stale.push(`slot ${n}: worktree add failed: ${added.err.trim()}`);
          continue;
        }
        // Never hand out a tree that is not on the claimed branch.
        const head = git(['-C', candidate.worktree, 'branch', '--show-current']).out.trim();
        if (head !== candidate.branch) {
          git(['worktree', 'remove', '--force', candidate.worktree]);
          stale.push(`slot ${n}: worktree on ${head || 'detached HEAD'}, not ${candidate.branch}`);
          continue;
        }
      }
      save([...slots, candidate]);
      return candidate;
    }
    throw new Error(
      `agent-slot: no clean slot (max ${MAX_SLOTS}) — queue, do not share a checkout` +
        (stale.length
          ? `\nstale, clean up first:\n  ${stale.join('\n  ')}\n` +
            '  (merge or delete the branch, then: git worktree remove <path>)'
          : ''),
    );
  });
  console.log(JSON.stringify(slot, null, 2));
} else if (command === 'release') {
  const n = Number(arg);
  const slot = load().find((s) => s.slot === n);
  if (!slot) {
    console.log(`slot ${n} not claimed`);
  } else {
    if (!process.argv.includes('--keep-worktree') && existsSync(slot.worktree)) {
      const owner = registeredWorktrees().get(slot.worktree);
      if (owner === slot.branch) {
        const removed = git(['worktree', 'remove', slot.worktree]);
        if (!removed.ok) {
          console.error(
            `agent-slot: worktree remove failed, slot ${n} stays claimed: ${removed.err.trim()}\n` +
              `  clean/commit in ${slot.worktree}, or release with --keep-worktree`,
          );
          process.exit(1);
        }
      } else {
        console.error(
          `agent-slot: ${slot.worktree} is on ${owner ?? 'no branch'}, not ${slot.branch}; leaving it in place`,
        );
      }
    }
    await withLock(() => save(load().filter((s) => s.slot !== n)));
    console.log(`released slot ${n}`);
  }
} else if (command === 'gc') {
  git(['worktree', 'prune']);
  const { kept, dropped } = await withLock(() => {
    const slots = load();
    // pid is the short-lived claim process, never a liveness signal;
    // a slot is dead when its worktree directory is gone.
    const kept = slots.filter((s) => existsSync(s.worktree));
    save(kept);
    return { kept, dropped: slots.length - kept.length };
  });
  console.log(`gc: ${kept.length} live slot(s), dropped ${dropped} with missing worktree`);
} else {
  const slots = load();
  if (slots.length === 0) console.log('no slots claimed');
  for (const s of slots)
    console.log(
      `slot ${s.slot}: ${s.task} branch=${s.branch} dev=${s.devPort} api=${s.apiPort} schema=${s.dbSchema} since ${s.claimedAt}`,
    );
}
