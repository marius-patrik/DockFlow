/**
 * Failure recovery (.agents/requirements/autonomy.md item 15): retry the step,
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
import { decideRecovery } from './decide-recovery';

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

export const PERMANENT: [RegExp, string][] = [
  [/\b(401|403)\b|unauthorized|forbidden|permission denied|EACCES/i, 'auth/permission'],
  [/spec(ification)? (conflict|contradiction)|conflicts? with (the )?spec/i, 'spec conflict'],
  [
    /dependency (approval|decision)|needs? (maintainer|owner|human) (approval|decision|pick)/i,
    'human decision',
  ],
  [/no such (file|directory).*\.env|missing (api key|credential|secret)/i, 'missing credential'],
  [/invalid (argument|request|input)|malformed (request|payload)/i, 'invalid request'],
];

export const TRANSIENT: [RegExp, string][] = [
  [/\b429\b|rate.?limit|too many requests/i, 'rate limited'],
  [/\b(500|502|503|504)\b|bad gateway|service unavailable/i, 'upstream 5xx'],
  [/ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|socket hang up/i, 'network'],
  [/timed? ?out|deadline exceeded/i, 'timeout'],
  [/oom.?killed|out of memory|ENOSPC|no space left/i, 'resource pressure'],
  [/lock (held|busy)|EX_TEMPFAIL|heavy-gate.*(busy|full)/i, 'gate busy'],
];

export const MODEL_FIXABLE: [RegExp, string][] = [
  [/error TS\d+|typeerror|referenceerror|syntaxerror/i, 'type/runtime error'],
  [/assertionerror|expect\(.*\)\.(toBe|toEqual)|test(s)? failed/i, 'test failure'],
  [/merge conflict|CONFLICT \(|automatic merge failed/i, 'merge conflict'],
  [/lint|biome.*(error|✖)|format.*(error|diff)/i, 'lint/format'],
  [/cannot find (module|name)|is not exported|no exported member/i, 'missing import/export'],
];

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
