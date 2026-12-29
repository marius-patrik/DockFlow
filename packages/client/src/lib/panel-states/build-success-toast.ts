/** Quiet success feedback (UX §3): confirmation, Undo when reversible. */
export interface SuccessToastOptions {
  type: 'success';
  title: string;
  description?: string;
  actionProps?: { children: string; onClick: () => void };
}

export function buildSuccessToast(input: {
  title: string;
  description?: string | undefined;
  undoLabel?: string | undefined;
  onUndo?: (() => void) | undefined;
}): SuccessToastOptions {
  return {
    type: 'success',
    title: input.title,
    ...(input.description ? { description: input.description } : {}),
    ...(input.onUndo
      ? {
          actionProps: {
            children: input.undoLabel?.trim() ? input.undoLabel.trim() : 'Undo',
            onClick: input.onUndo,
          },
        }
      : {}),
  };
}
