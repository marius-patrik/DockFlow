/**
 * Concurrency variants as descriptors (#1735).
 *
 * Each case is an ordered operation list across actors with relative
 * delays; the sandbox executor schedules them and the oracle asserts
 * the named invariant (no lost update, no silent overwrite, visible
 * conflict, …). Systematic variants cross scenario x actor count x
 * timing; seeded random interleavings cover orderings beyond that.
 */

import { deriveSeed, normalizeSeed, SeededRng } from './generate-seed';
import type { EquivalenceClass, Expectation, GeneratedCase } from './generate-types';

export const CONCURRENCY_CLASSES: readonly EquivalenceClass[] = [
  { id: 'edit-edit', description: 'two actors edit the same document' },
  { id: 'save-delete', description: 'save races delete of the same file' },
  { id: 'rename-edit', description: 'rename races edit of the same file' },
  { id: 'settings-toggle', description: 'same setting toggled by two actors' },
  { id: 'double-submit', description: 'same form submitted twice' },
  { id: 'stale-save', description: 'save based on a stale version' },
  { id: 'offline-reconnect', description: 'edits made offline replay on reconnect' },
  { id: 'reorder-reorder', description: 'two actors reorder the same list' },
  { id: 'open-close', description: 'tab opened and closed concurrently' },
  { id: 'random', description: 'seeded random interleavings' },
];

export interface ConcurrencyOp {
  actor: number;
  action: string;
  target: string;
  /** Delay from case start, ms. Equal delays = simultaneous. */
  delayMs: number;
}

export interface ConcurrencyCaseValue {
  scenario: string;
  actorCount: number;
  timing: 'simultaneous' | 'staggered' | 'sequential';
  ops: ConcurrencyOp[];
  /** Invariant the oracle must assert after execution. */
  invariant: string;
}

interface Scenario {
  id: string;
  /** One action per actor role; extra actors repeat the last role. */
  actions: readonly string[];
  target: string;
  invariant: string;
}

const SCENARIOS: readonly Scenario[] = [
  {
    id: 'edit-edit',
    actions: ['edit-document', 'edit-document'],
    target: 'document:explorer',
    invariant: 'no lost update: both edits present or a visible conflict',
  },
  {
    id: 'save-delete',
    actions: ['save-file', 'delete-file'],
    target: 'file:explorer.txt',
    invariant: 'exactly one outcome wins and the loser sees a visible error',
  },
  {
    id: 'rename-edit',
    actions: ['rename-file', 'edit-file'],
    target: 'file:explorer.txt',
    invariant: 'edit lands in the renamed file or fails visibly, never a ghost file',
  },
  {
    id: 'settings-toggle',
    actions: ['toggle-setting', 'toggle-setting'],
    target: 'setting:general.autosave',
    invariant: 'final value equals one actor value and both UIs converge to it',
  },
  {
    id: 'double-submit',
    actions: ['submit-form', 'submit-form'],
    target: 'form:explorer',
    invariant: 'exactly one record created; second submit is deduplicated or rejected visibly',
  },
  {
    id: 'stale-save',
    actions: ['save-current-version', 'save-stale-version'],
    target: 'document:explorer',
    invariant: 'stale save is rejected or merged visibly, never silent overwrite',
  },
  {
    id: 'offline-reconnect',
    actions: ['edit-offline-then-reconnect', 'edit-online'],
    target: 'document:explorer',
    invariant: 'offline edits replay without losing online edits, or conflict is visible',
  },
  {
    id: 'reorder-reorder',
    actions: ['reorder-list', 'reorder-list'],
    target: 'list:explorer',
    invariant: 'final order is one actor order, identical on both actors',
  },
  {
    id: 'open-close',
    actions: ['open-tab', 'close-tab'],
    target: 'tab:explorer',
    invariant: 'tab ends open or closed consistently, no zombie tab',
  },
];

const TIMINGS = ['simultaneous', 'staggered', 'sequential'] as const;

function delayFor(timing: (typeof TIMINGS)[number], actor: number): number {
  if (timing === 'simultaneous') return 0;
  if (timing === 'staggered') return actor * 50;
  return actor * 1000;
}

function scenarioCase(
  scenario: Scenario,
  actorCount: number,
  timing: (typeof TIMINGS)[number],
): ConcurrencyCaseValue {
  const ops = Array.from({ length: actorCount }, (_, actor) => ({
    actor,
    action: scenario.actions[Math.min(actor, scenario.actions.length - 1)] as string,
    target: scenario.target,
    delayMs: delayFor(timing, actor),
  }));
  return { scenario: scenario.id, actorCount, timing, ops, invariant: scenario.invariant };
}

export interface ConcurrencyOptions {
  seed?: number | string;
  /** Actor counts for the systematic cross product. Default [2, 3]. */
  actorCounts?: readonly number[];
  randomCount?: number;
}

/**
 * Systematic scenario x actor-count x timing cases, then seeded
 * random interleavings (random scenario, actors, per-op delays).
 */
export function generateConcurrencyCases(
  options: ConcurrencyOptions = {},
): GeneratedCase<ConcurrencyCaseValue>[] {
  const seed = normalizeSeed(options.seed);
  const actorCounts = options.actorCounts ?? [2, 3];
  for (const count of actorCounts) {
    if (!Number.isInteger(count) || count < 2) {
      throw new RangeError(`actor count must be an integer >= 2, got ${count}`);
    }
  }
  const rng = new SeededRng(deriveSeed(seed, 'concurrency'));
  const cases: GeneratedCase<ConcurrencyCaseValue>[] = [];
  const push = (classId: string, expectation: Expectation, value: ConcurrencyCaseValue) => {
    cases.push({
      id: `concurrency:${classId}:${cases.length}`,
      domain: 'concurrency',
      classId,
      index: cases.length,
      seed,
      expectation,
      value,
    });
  };
  for (const scenario of SCENARIOS) {
    for (const actorCount of actorCounts) {
      for (const timing of TIMINGS) {
        push(
          scenario.id,
          timing === 'simultaneous' ? 'boundary' : 'valid',
          scenarioCase(scenario, actorCount, timing),
        );
      }
    }
  }
  const randomCount = options.randomCount ?? 16;
  for (let i = 0; i < randomCount; i++) {
    const scenario = rng.pick(SCENARIOS);
    const actorCount = rng.int(2, 4);
    const base = scenarioCase(scenario, actorCount, 'simultaneous');
    const ops = rng
      .shuffle(base.ops)
      .map((op) => ({ ...op, delayMs: rng.pick([0, 0, 10, 50, 250]) }));
    push('random', 'boundary', { ...base, timing: 'staggered', ops });
  }
  return cases;
}
