import { type PromptOptions, setQueue } from './prompt-store';
import { emit } from './prompt-store-emit';
import { queue } from '@dockflow/server/video-convert/part-01';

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
