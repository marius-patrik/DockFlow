/**
 * Queue behind the shared in-app prompt dialog. Native `window.prompt`
 * is unthemed, blocks the renderer, and cannot be styled or localised;
 * callers use `promptText` instead and `PromptDialogHost` renders the
 * head of this queue. Requests resolve sequentially, fail-closed:
 * cancel/Escape/backdrop resolve `null`, only the confirm action
 * resolves a string (possibly empty, matching native prompt semantics).
 */
export interface PromptOptions {
  title: string;
  initialValue?: string | undefined;
  confirmLabel?: string | undefined;
  cancelLabel?: string | undefined;
  placeholder?: string | undefined;
  description?: string | undefined;
  inputMode?: 'text' | 'decimal' | 'numeric' | 'search' | undefined;
}

export interface PromptRequest extends Required<Pick<PromptOptions, 'title'>> {
  id: number;
  initialValue: string;
  confirmLabel?: string | undefined;
  cancelLabel?: string | undefined;
  placeholder?: string | undefined;
  description?: string | undefined;
  inputMode?: PromptOptions['inputMode'];
  resolve: (value: string | null) => void;
}

export let queue: PromptRequest[] = [];

export function setQueue(next: PromptRequest[]): void {
  queue = next;
}

export const listeners = new Set<() => void>();
