/**
 * Queue behind the shared in-app prompt dialog. Native `window.prompt`
 * is unthemed, blocks the renderer, and cannot be styled or localised;
 * callers use `promptText` instead and `PromptDialogHost` renders the
 * head of this queue. Requests resolve sequentially, fail-closed:
 * cancel/Escape/backdrop resolve `null`, only the confirm action
 * resolves a string (possibly empty, matching native prompt semantics).
 */
export interface PromptRequest {
  id: number;
  title: string;
  initialValue: string;
  confirmLabel?: string | undefined;
  resolve: (value: string | null) => void;
}

let nextId = 1;
let queue: PromptRequest[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribePrompts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function currentPrompt(): PromptRequest | null {
  return queue[0] ?? null;
}

export function enqueuePrompt(
  title: string,
  initialValue: string,
  confirmLabel?: string,
): Promise<string | null> {
  return new Promise((resolve) => {
    queue = [...queue, { id: nextId++, title, initialValue, confirmLabel, resolve }];
    emit();
  });
}

/** Resolve the head request; a stale id (already settled) is a no-op. */
export function resolvePrompt(id: number, value: string | null): void {
  const head = queue[0];
  if (!head || head.id !== id) return;
  queue = queue.slice(1);
  head.resolve(value);
  emit();
}
