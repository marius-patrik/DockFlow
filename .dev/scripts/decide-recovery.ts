import { backoffSeconds } from './backoff-seconds';
import { classifyRecovery } from './classify-recovery';
import type { DeadLetter, RecoveryClass, RecoveryInput, RecoveryVerdict } from './failure-recovery';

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
