import { queue, setQueue } from './prompt-store';
import { emit } from './prompt-store-emit';

/** Resolve the head request; a stale id (already settled) is a no-op. */
export function resolvePrompt(id: number, value: string | null): void {
  const head = queue[0];
  if (!head || head.id !== id) return;
  setQueue(queue.slice(1));
  head.resolve(value);
  emit();
}
