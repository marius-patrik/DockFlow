/**
 * Capacity watchdog (2026-12-28): capacity kept draining until
 * the owner prodded, on both coordinators. This is the mechanism:
 * one reconciled count, a load-aware cap, and concrete refill
 * assignments from TODO whenever running < cap.
 *
 *   bun .dev/scripts/capacity-watchdog.ts --running <n> [--cap 8]
 *     [--owner integrator|coordinator|both] [--json] [--check]
 *   bun .dev/scripts/dispatch.ts --check --running <n>   (same check)
 *
 * --check exits 1 while refill assignments exist, so a coordinator
 * (or the 5-minute systemd timer, .dev/ops/systemd/dockflow-capacity.*)
 * cannot report "max capacity" while slots sit empty. The timer
 * writes .capacity-status.json; coordinators read it and spawn the
 * assignments — spawning agents is the coordinator's job, this
 * script makes the shortfall impossible to miss or miscount.
 *
 * Partition: the integrator (owner id `integrator`) owns odd TODO rows
 * + integration/landing, the second coordinator (owner id `coordinator`)
 * even TODO rows (deterministic, no negotiation). Dependent rows
 * (files overlap an active branch's row) stack on that branch;
 * independent rows are new stack roots into dev.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { evaluateLoad } from './evaluate-load';
import { parseLoadThresholds } from './parse-load-thresholds';
import { readLoadSample } from './read-load-sample';

export interface TodoRow {
  number: number;
  title: string;
  priority: string;
  active: boolean;
  branch: string;
  files: string[];
  status: string;
}

export interface RefillAssignment {
  row: number;
  title: string;
  owner: 'integrator' | 'coordinator';
  slug: string;
  stackOn: string | null;
  command: string;
}

export interface CapacityPlan {
  cap: number;
  effectiveCap: number;
  running: number;
  shortfall: number;
  loadOk: boolean;
  loadReasons: string[];
  counts: {
    todo: number;
    active: number;
    unclaimed: number;
    integrator: number;
    coordinator: number;
  };
  assignments: RefillAssignment[];
  atMax: boolean;
}

export function parseTodoRows(markdown: string): TodoRow[] {
  const rows: TodoRow[] = [];
  for (const line of markdown.split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    const item = /^(\d+)\.\s+(.+)$/.exec(cells[0] ?? '');
    if (!item || cells.length < 6) continue;
    rows.push({
      number: Number(item[1]),
      title: item[2] ?? '',
      priority: cells[1] ?? '',
      active: (cells[2] ?? '').toLowerCase() === 'yes',
      branch: (cells[3] ?? '').replaceAll('`', ''),
      files: (cells[4] ?? '')
        .split(',')
        .map((f) => f.replaceAll('`', '').trim())
        .filter(Boolean),
      status: cells[5] ?? '',
    });
  }
  return rows;
}

export function slugify(title: string, row: number): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return `todo-${row}-${slug || 'task'}`;
}

// Marker text is gate-coupled (.dev/scripts/todo-table.ts); `owner` alternative
// keeps this working when the marker is renamed.
const BLOCKED =
  /needs (maintainer|owner) approval|do not implement|pending (maintainer|owner)|frozen/i;

export function planCapacity(input: {
  rows: TodoRow[];
  running: number;
  cap: number;
  loadOk: boolean;
  loadReasons?: string[];
  owner?: 'integrator' | 'coordinator' | 'both';
}): CapacityPlan {
  const { rows, running, cap, loadOk } = input;
  const owner = input.owner ?? 'both';
  // Load-aware cap: overloaded machine halves new starts (never below
  // what is already running — the watchdog refills, it does not kill).
  const effectiveCap = loadOk ? cap : Math.max(running, Math.ceil(cap / 2));
  const shortfall = Math.max(0, effectiveCap - running);
  const active = rows.filter((r) => r.active);
  const unclaimed = rows.filter((r) => !r.active && r.priority === 'P0' && !BLOCKED.test(r.status));
  const ownerOf = (r: TodoRow): 'integrator' | 'coordinator' =>
    r.number % 2 === 1 ? 'integrator' : 'coordinator';
  const pool = unclaimed.filter((r) => owner === 'both' || ownerOf(r) === owner);
  const assignments = pool.slice(0, shortfall).map((r): RefillAssignment => {
    const parent = active.find(
      (a) => a.branch.startsWith('agent/') && a.files.some((f) => r.files.includes(f)),
    );
    const slug = slugify(r.title, r.number);
    return {
      row: r.number,
      title: r.title,
      owner: ownerOf(r),
      slug,
      stackOn: parent?.branch ?? null,
      command: `bun .dev/scripts/dispatch.ts ${slug}${parent ? ` --stack-on ${parent.branch}` : ''}`,
    };
  });
  return {
    cap,
    effectiveCap,
    running,
    shortfall,
    loadOk,
    loadReasons: input.loadReasons ?? [],
    counts: {
      todo: rows.length,
      active: active.length,
      unclaimed: unclaimed.length,
      integrator: unclaimed.filter((r) => ownerOf(r) === 'integrator').length,
      coordinator: unclaimed.filter((r) => ownerOf(r) === 'coordinator').length,
    },
    assignments,
    atMax: assignments.length === 0,
  };
}

function argValue(args: string[], name: string): string | undefined {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const root = path.resolve(import.meta.dir, '../..');
  const planFile = ['.agents/PLAN.md', '.agents/TODO.md']
    .map((f) => path.join(root, f))
    .find((f) => existsSync(f));
  if (!planFile) {
    console.error('capacity-watchdog: no .agents/PLAN.md or TODO.md');
    process.exit(64);
  }
  const running = Number(argValue(args, '--running') ?? process.env.DOCKFLOW_RUNNING_AGENTS ?? 0);
  const cap = Number(argValue(args, '--cap') ?? process.env.DOCKFLOW_CAPACITY_CAP ?? 8);
  const owner = (argValue(args, '--owner') ?? 'both') as 'integrator' | 'coordinator' | 'both';
  if (!Number.isFinite(running) || !Number.isFinite(cap) || cap < 1) {
    console.error(
      'usage: capacity-watchdog.ts --running <n> [--cap 8] [--owner integrator|coordinator|both] [--json] [--check]',
    );
    process.exit(64);
  }
  const load = evaluateLoad(readLoadSample(), parseLoadThresholds());
  const plan = planCapacity({
    rows: parseTodoRows(readFileSync(planFile, 'utf8')),
    running,
    cap,
    loadOk: load.ok,
    loadReasons: load.reasons,
    owner,
  });
  const status = { measuredAt: new Date().toISOString(), ...plan };
  writeFileSync(path.join(root, '.capacity-status.json'), `${JSON.stringify(status, null, 2)}\n`);
  if (args.includes('--json')) console.log(JSON.stringify(status, null, 2));
  else {
    console.log(
      `capacity: running ${plan.running}/${plan.effectiveCap} effective cap (cap ${plan.cap}, load ${plan.loadOk ? 'ok' : `overloaded: ${plan.loadReasons.join('; ')}`})`,
    );
    console.log(
      `counts: TODO ${plan.counts.todo} = active ${plan.counts.active} + unclaimed P0 ${plan.counts.unclaimed} (integrator ${plan.counts.integrator} + coordinator ${plan.counts.coordinator}) + blocked/other ${plan.counts.todo - plan.counts.active - plan.counts.unclaimed}`,
    );
    for (const a of plan.assignments)
      console.log(`refill [${a.owner}] row ${a.row} ${a.title}\n  ${a.command}`);
    console.log(
      plan.atMax ? 'capacity: at max' : `capacity: BELOW MAX by ${plan.assignments.length}`,
    );
  }
  process.exit(args.includes('--check') && !plan.atMax ? 1 : 0);
}
