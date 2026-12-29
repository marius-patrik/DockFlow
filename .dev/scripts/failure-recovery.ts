/**
 * Failure recovery (.agents/notes/plans/autonomy.md item 15): retry the step,
 * not the run. Classifies a failed step, decides whether another
 * attempt is allowed, and — when the budget is exhausted or the
 * failure is permanent — emits a dead-letter record with a reason.
 * Never a silent infinite requeue.
 *
 * Classes:
 *   transient     429/5xx/timeout/network/resource pressure — retry
 *                 the same step after capped exponential backoff.
 *   model-fixable type/lint/test/assertion/merge-conflict errors —
 *                 retry only with a changed approach (the caller
 *                 must supply a new approach note; an identical
 *                 retry is refused as a loop).
 *   permanent     auth/permission/spec-conflict/missing dependency
 *                 decision — fail fast, dead-letter, ask a human.
 *   budget        attempts/time/cost budget exhausted — dead-letter.
 *
 * Usage:
 *   bun .dev/scripts/failure-recovery.ts --log <file|-> --attempt N
 *     [--max-attempts N] [--approach <note>] [--previous-approach <note>]
 *     [--task <id>] [--step <name>] [--checkpoint <sha>] [--json]
 * Exit 0 = retry allowed, 2 = dead-letter, 1 = usage error.
 * The tool only decides; it never re-runs anything itself.
 */
import { readFileSync } from 'node:fs';

export type RecoveryClass = 'transient' | 'model-fixable' | 'permanent' | 'budget';

export interface RecoveryInput {
  log: string;
  attempt: number; // attempts already made (>= 1)
  maxAttempts?: number | undefined;
  approach?: string | undefined;
  previousApproach?: string | undefined;
  task?: string | undefined;
  step?: string | undefined;
  checkpoint?: string | undefined;
}

export interface DeadLetter {
  task: string;
  step: string;
  class: RecoveryClass;
  reason: string;
  attempts: number;
  checkpoint: string | null;
  nextAction: string;
}

export interface RecoveryVerdict {
  class: RecoveryClass;
  signals: string[];
  retry: boolean;
  /** Seconds to wait before the retry; 0 when not retrying. */
  backoffSeconds: number;
  reason: string;
  deadLetter: DeadLetter | null;
}

const PERMANENT: [RegExp, string][] = [
  [/\b(401|403)\b|unauthorized|forbidden|permission denied|EACCES/i, 'auth/permission'],
  [/spec(ification)? (conflict|contradiction)|conflicts? with (the )?spec/i, 'spec conflict'],
  [
    /dependency (approval|decision)|needs? (maintainer|owner|human) (approval|decision|pick)/i,
    'human decision',
  ],
  [/no such (file|directory).*\.env|missing (api key|credential|secret)/i, 'missing credential'],
  [/invalid (argument|request|input)|malformed (request|payload)/i, 'invalid request'],
];

const TRANSIENT: [RegExp, string][] = [
  [/\b429\b|rate.?limit|too many requests/i, 'rate limited'],
  [/\b(500|502|503|504)\b|bad gateway|service unavailable/i, 'upstream 5xx'],
  [/ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|socket hang up/i, 'network'],
  [/timed? ?out|deadline exceeded/i, 'timeout'],
  [/oom.?killed|out of memory|ENOSPC|no space left/i, 'resource pressure'],
  [/lock (held|busy)|EX_TEMPFAIL|heavy-gate.*(busy|full)/i, 'gate busy'],
];

const MODEL_FIXABLE: [RegExp, string][] = [
  [/error TS\d+|typeerror|referenceerror|syntaxerror/i, 'type/runtime error'],
  [/assertionerror|expect\(.*\)\.(toBe|toEqual)|test(s)? failed/i, 'test failure'],
  [/merge conflict|CONFLICT \(|automatic merge failed/i, 'merge conflict'],
  [/lint|biome.*(error|✖)|format.*(error|diff)/i, 'lint/format'],
  [/cannot find (module|name)|is not exported|no exported member/i, 'missing import/export'],
];

function matchSignals(log: string, rules: [RegExp, string][]): string[] {
  return rules.filter(([re]) => re.test(log)).map(([, signal]) => signal);
}

export function classifyRecovery(log: string): { class: RecoveryClass; signals: string[] } {
  const permanent = matchSignals(log, PERMANENT);
  if (permanent.length) return { class: 'permanent', signals: permanent };
  const transient = matchSignals(log, TRANSIENT);
  const fixable = matchSignals(log, MODEL_FIXABLE);
  // A concrete code error beats a generic timeout mention in the log.
  if (fixable.length && !/\b429\b|rate.?limit/i.test(log)) {
    return { class: 'model-fixable', signals: fixable };
  }
  if (transient.length) return { class: 'transient', signals: transient };
  if (fixable.length) return { class: 'model-fixable', signals: fixable };
  // Unknown: one changed-approach retry is cheaper than a human ping,
  // but it still counts against the budget.
  return { class: 'model-fixable', signals: ['unclassified'] };
}

/** Capped exponential backoff, deterministic (no RNG): 5,10,20,…≤300s. */
export function backoffSeconds(attempt: number): number {
  const n = Math.max(1, Math.floor(attempt));
  return Math.min(300, 5 * 2 ** (n - 1));
}

function deadLetter(input: RecoveryInput, klass: RecoveryClass, reason: string): DeadLetter {
  return {
    task: input.task?.trim() || 'unspecified',
    step: input.step?.trim() || 'unspecified',
    class: klass,
    reason,
    attempts: Math.max(1, Math.floor(input.attempt)),
    checkpoint: input.checkpoint?.trim() || null,
    nextAction:
      klass === 'permanent'
        ? 'human decision required; do not requeue'
        : 'review dead-letter, fix root cause or raise budget explicitly, then re-dispatch from checkpoint',
  };
}

export function decideRecovery(input: RecoveryInput): RecoveryVerdict {
  const attempt = Math.max(1, Math.floor(input.attempt));
  const maxAttempts = Math.max(1, Math.floor(input.maxAttempts ?? 3));
  const { class: klass, signals } = classifyRecovery(input.log);

  if (klass === 'permanent') {
    const reason = `permanent failure (${signals.join(', ')}); fail fast`;
    return {
      class: klass,
      signals,
      retry: false,
      backoffSeconds: 0,
      reason,
      deadLetter: deadLetter(input, klass, reason),
    };
  }
  if (attempt >= maxAttempts) {
    const reason = `budget exhausted: ${attempt}/${maxAttempts} attempts (${klass}: ${signals.join(', ')})`;
    return {
      class: 'budget',
      signals,
      retry: false,
      backoffSeconds: 0,
      reason,
      deadLetter: deadLetter(input, 'budget', reason),
    };
  }
  if (klass === 'model-fixable') {
    const approach = input.approach?.trim();
    const previous = input.previousApproach?.trim();
    if (!approach || (previous && approach === previous)) {
      const reason =
        'model-fixable retry requires a changed approach note; identical retry refused as a loop';
      return {
        class: klass,
        signals,
        retry: false,
        backoffSeconds: 0,
        reason,
        deadLetter: deadLetter(input, klass, reason),
      };
    }
    return {
      class: klass,
      signals,
      retry: true,
      backoffSeconds: 0,
      reason: `retry step with changed approach (attempt ${attempt + 1}/${maxAttempts})`,
      deadLetter: null,
    };
  }
  const wait = backoffSeconds(attempt);
  return {
    class: klass,
    signals,
    retry: true,
    backoffSeconds: wait,
    reason: `transient (${signals.join(', ')}); retry step after ${wait}s (attempt ${attempt + 1}/${maxAttempts})`,
    deadLetter: null,
  };
}

/** A dead-letter is only valid with task, step, reason and next action. */
export function validateDeadLetter(record: unknown): string[] {
  if (!record || typeof record !== 'object') return ['not an object'];
  const r = record as Record<string, unknown>;
  const problems: string[] = [];
  for (const field of ['task', 'step', 'reason', 'nextAction']) {
    if (
      typeof r[field] !== 'string' ||
      !(r[field] as string).trim() ||
      r[field] === 'unspecified'
    ) {
      problems.push(`missing ${field}`);
    }
  }
  if (!['transient', 'model-fixable', 'permanent', 'budget'].includes(String(r.class))) {
    problems.push('unknown class');
  }
  if (typeof r.attempts !== 'number' || r.attempts < 1) problems.push('attempts < 1');
  return problems;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const get = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const logPath = get('--log');
  const attempt = Number(get('--attempt') ?? '1');
  if (!logPath || !Number.isFinite(attempt)) {
    console.error(
      'usage: failure-recovery.ts --log <file|-> --attempt N [--max-attempts N] [--approach <note>] [--previous-approach <note>] [--task <id>] [--step <name>] [--checkpoint <sha>] [--json]',
    );
    process.exit(1);
  }
  const log = logPath === '-' ? readFileSync(0, 'utf8') : readFileSync(logPath, 'utf8');
  const verdict = decideRecovery({
    log,
    attempt,
    maxAttempts: Number(get('--max-attempts') ?? '3'),
    approach: get('--approach'),
    previousApproach: get('--previous-approach'),
    task: get('--task'),
    step: get('--step'),
    checkpoint: get('--checkpoint'),
  });
  if (args.includes('--json')) console.log(JSON.stringify(verdict, null, 2));
  else {
    console.log(`${verdict.retry ? 'RETRY' : 'DEAD-LETTER'} [${verdict.class}] ${verdict.reason}`);
    if (verdict.deadLetter) console.log(JSON.stringify(verdict.deadLetter, null, 2));
  }
  process.exit(verdict.retry ? 0 : 2);
}
