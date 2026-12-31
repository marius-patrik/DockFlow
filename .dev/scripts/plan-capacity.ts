import {
  BLOCKED,
  type CapacityPlan,
  type RefillAssignment,
  type TodoRow,
} from './capacity-watchdog';
import { slugify } from './slugify';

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
