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
import { parseTodoRows } from './capacity-watchdog-parse-todo-rows';
import { evaluateLoad } from './evaluate-load';
import { parseLoadThresholds } from './parse-load-thresholds';
import { planCapacity } from './plan-capacity';
import { readLoadSample } from './read-load-sample';

function argValue(args: string[], name: string): string | undefined {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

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

// keeps this working when the marker is renamed.
export const BLOCKED =
  /needs (maintainer|owner) approval|do not implement|pending (maintainer|owner)|frozen/i;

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
