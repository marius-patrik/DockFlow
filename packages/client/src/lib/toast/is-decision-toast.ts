/**
 * Decision toasts (UX §13): an error or warning carrying an action
 * is asking the user to choose (Retry, Open conversation…). Those
 * never live only as a dismissible toast — the notification centre
 * keeps them as inbox entries until the action runs, so closing or
 * missing the toast cannot silently drop the choice. Pure.
 */
export interface DecisionToastOptions {
  type?: string | undefined;
  actionProps?: unknown;
}

export function isDecisionToast(options: DecisionToastOptions): boolean {
  return (
    (options.type === 'error' || options.type === 'warning') && options.actionProps !== undefined
  );
}
