/**
 * Agent slot allocator (docs/plans/autonomy.md): one agent = one slot =
 * one worktree/branch/port-block/DB-schema/scratch-dir. Worktrees isolate
 * files only; slots isolate the rest. State: data/agent-slots.json
 * (DOCKFLOW_SLOT_STATE overrides, for tests).
 *
 * Usage:
 *   bun scripts/agent-slot.ts claim <task-slug> [--no-worktree]
 *     (worktree-by-default since autonomy phase 2: claim always
 *     creates the slot worktree/branch; --no-worktree is the
 *     explicit opt-out for read-only/docs slots only. Coordinators
 *     should use scripts/dispatch.ts, which also writes .slot.env.)
 *   bun scripts/agent-slot.ts release <slot> [--remove-worktree]
 *   bun scripts/agent-slot.ts list
 *   bun scripts/agent-slot.ts gc        # drop slots whose pid is dead
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '..');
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

/** File lock via atomic mkdir; serialises claim/release across agents. */
async function withLock<T>(fn: () => T): Promise<T> {
  const lockDir = `${statePath}.lock`;
  mkdirSync(path.dirname(statePath), { recursive: true });
  const deadline = Date.now() + 10_000;
  for (;;) {
    try {
      mkdirSync(lockDir);
      break;
    } catch {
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

const [command, arg] = process.argv.slice(2);

if (command === 'claim') {
  if (!arg) throw new Error('usage: agent-slot claim <task-slug> [--no-worktree]');
  const slot = await withLock(() => {
    const slots = load();
    const taken = new Set(slots.map((s) => s.slot));
    for (let n = 1; n <= MAX_SLOTS; n++) {
      if (!taken.has(n)) {
        const s = slotFor(n, arg);
        save([...slots, s]);
        return s;
      }
    }
    throw new Error(`agent-slot: all ${MAX_SLOTS} slots taken — queue, do not share a checkout`);
  });
  if (!process.argv.includes('--no-worktree')) {
    const proc = Bun.spawn(['git', 'worktree', 'add', slot.worktree, '-b', slot.branch], {
      cwd: root,
      stdout: 'inherit',
      stderr: 'inherit',
    });
    if ((await proc.exited) !== 0)
      console.error('agent-slot: worktree add failed (branch may exist)');
  }
  console.log(JSON.stringify(slot, null, 2));
} else if (command === 'release') {
  const n = Number(arg);
  const slot = load().find((s) => s.slot === n);
  await withLock(() => save(load().filter((s) => s.slot !== n)));
  if (slot && process.argv.includes('--remove-worktree')) {
    const proc = Bun.spawn(['git', 'worktree', 'remove', slot.worktree], {
      cwd: root,
      stdout: 'inherit',
      stderr: 'inherit',
    });
    if ((await proc.exited) !== 0)
      console.error(
        `agent-slot: worktree remove failed (dirty?) — remove manually: git worktree remove ${slot.worktree}`,
      );
  }
  console.log(`released slot ${n}`);
} else if (command === 'gc') {
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  const kept = await withLock(() => {
    const slots = load().filter((s) => alive(s.pid));
    save(slots);
    return slots;
  });
  console.log(`gc: ${kept.length} live slot(s)`);
} else {
  const slots = load();
  if (slots.length === 0) console.log('no slots claimed');
  for (const s of slots)
    console.log(
      `slot ${s.slot}: ${s.task} branch=${s.branch} dev=${s.devPort} api=${s.apiPort} schema=${s.dbSchema} since ${s.claimedAt}`,
    );
}
