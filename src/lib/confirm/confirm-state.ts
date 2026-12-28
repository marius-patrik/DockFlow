/**
 * Shared in-app confirmation state (P0 row 42): destructive/irreversible
 * actions get a themed, localised, accessible AlertDialog instead of the
 * browser's native `window.confirm` (unthemed, unlocalised, blocks the
 * main thread, invisible to the shell's focus and motion systems).
 *
 * Contract: a request resolves true only when the user picks the action;
 * cancel, Escape, backdrop dismissal and a missing host all resolve
 * false (fail-closed — no action runs unconfirmed). Requests queue
 * sequentially so overlapping prompts never stack or drop.
 */
export interface ConfirmOptions {
  title: string;
  description?: string;
  /** Label of the confirming action; defaults to the localised "Confirm". */
  actionLabel?: string;
  /**
   * Label of the dismissing action; defaults to the localised "Cancel".
   * Name the outcome when dismissal does something other than abort
   * ("Keep artwork", "Discard timings", "Start over") — buttons are
   * outcomes, never Yes/No (UX checklist §4).
   */
  cancelLabel?: string;
  /** Render the action as destructive (red) when true. */
  destructive?: boolean;
  /**
   * Typed confirmation (UX §12): only for irreversible vault/account
   * actions — the action arms when the user types this exact phrase
   * (usually the object's name).
   */
  requireTypedText?: string;
}

export interface PendingConfirm extends ConfirmOptions {
  id: number;
}

export type ConfirmEntry = PendingConfirm & { resolve: (value: boolean) => void };
export type ConfirmListener = (pending: PendingConfirm | null) => void;

export const confirmState = {
  nextId: 1,
  current: null as ConfirmEntry | null,
  queue: [] as ConfirmEntry[],
  listeners: new Set<ConfirmListener>(),
};

export function notifyConfirmListeners(): void {
  for (const listener of confirmState.listeners) listener(confirmState.current);
}
