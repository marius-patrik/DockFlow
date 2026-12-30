import { ATTEMPTS_PER_TASK, DIMENSIONS, type EvalResults, type GoldenTask } from './golden-eval';

export function validateResults(results: EvalResults, tasks: GoldenTask[]): string[] {
  const errors: string[] = [];
  if (!results.date) errors.push('missing date');
  if (!results.model) errors.push('missing model');
  if (!results.agentsHash) errors.push('missing agentsHash');
  if (!Array.isArray(results.attempts)) return [...errors, 'attempts must be an array'];
  const known = new Set(tasks.map((t) => t.id));
  const counts = new Map<number, number>();
  for (const [i, attempt] of results.attempts.entries()) {
    if (!known.has(attempt.task)) errors.push(`attempt ${i}: unknown task ${attempt.task}`);
    counts.set(attempt.task, (counts.get(attempt.task) ?? 0) + 1);
    for (const dim of DIMENSIONS) {
      const value = attempt[dim];
      if (!Number.isInteger(value) || value < 0 || value > 2)
        errors.push(`attempt ${i} (task ${attempt.task}): ${dim} must be an integer 0-2`);
    }
  }
  for (const task of tasks) {
    const count = counts.get(task.id) ?? 0;
    if (count !== ATTEMPTS_PER_TASK)
      errors.push(`task ${task.id} (${task.title}): ${count} attempts, need ${ATTEMPTS_PER_TASK}`);
  }
  return errors;
}
