/** Teaching empty state model (UX §3): purpose, primary, secondary, shortcut. */
export interface EmptyStateActionModel {
  label: string;
  onAction: () => void;
}

export interface EmptyStateModel {
  title: string;
  purpose: string;
  primary: EmptyStateActionModel;
  secondary: EmptyStateActionModel | null;
  shortcutHint: string | null;
}

export function buildEmptyStateModel(input: {
  title: string;
  purpose: string;
  primary: EmptyStateActionModel;
  secondary?: EmptyStateActionModel | undefined;
  shortcutHint?: string | undefined;
}): EmptyStateModel {
  return {
    title: input.title.trim(),
    purpose: input.purpose.trim(),
    primary: { label: input.primary.label.trim(), onAction: input.primary.onAction },
    secondary: input.secondary
      ? { label: input.secondary.label.trim(), onAction: input.secondary.onAction }
      : null,
    shortcutHint: input.shortcutHint?.trim() ? input.shortcutHint.trim() : null,
  };
}
