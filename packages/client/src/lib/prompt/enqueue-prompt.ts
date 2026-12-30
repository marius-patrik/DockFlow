import { type PromptOptions, queue, setQueue } from './prompt-store';
import { emit } from './prompt-store-emit';

let nextId = 1;

export function enqueuePrompt(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => {
    setQueue([
      ...queue,
      { ...options, id: nextId++, initialValue: options.initialValue ?? '', resolve },
    ]);
    emit();
  });
}
