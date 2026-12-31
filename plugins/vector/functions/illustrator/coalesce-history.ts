import { arr } from './core-engine-arr';
import { rec } from './core-engine-rec';
import { str } from './core-engine-str';

/** Named undo steps; consecutive same-key entries (a drag) coalesce. */
export function coalesceHistory(entries: unknown) {
  const steps: { name: string; coalesceKey: string; count: number; userId: string }[] = [];
  for (const raw of arr(entries)) {
    const e = rec(raw);
    const key = str(e.coalesceKey);
    const last = steps[steps.length - 1];
    if (key && last && last.coalesceKey === key) last.count++;
    else
      steps.push({
        name: str(e.name) || 'Edit',
        coalesceKey: key,
        count: 1,
        userId: str(e.userId),
      });
  }
  return { steps, stepCount: steps.length, rawCount: arr(entries).length };
}
