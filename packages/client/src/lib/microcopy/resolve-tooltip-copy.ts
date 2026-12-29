/**
 * Tooltip copy (UX checklist §4, TODO row 39): a tooltip states the
 * action, its shortcut and the consequence where relevant — and never
 * repeats the visible label verbatim. When the action text is exactly
 * what the control already shows, the action line drops out and only
 * the added information (shortcut, consequence) remains; with neither,
 * there is no tooltip at all. Icon-only controls have no visible
 * label, so their action line always stays.
 */
export interface TooltipCopyParts {
  /** Action text, verb first, naming the object where ambiguous. */
  action?: string | undefined;
  /** Text the control already shows visibly (not its aria-label). */
  visibleLabel?: string | undefined;
  /** Display shortcut, e.g. "⌘S". */
  shortcut?: string | undefined;
  /** What happens when the action runs, one plain sentence. */
  consequence?: string | undefined;
}

export interface ResolvedTooltipCopy {
  action?: string;
  shortcut?: string;
  consequence?: string;
}

function normalise(text: string | undefined): string {
  return (text ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.…]+$/, '')
    .toLocaleLowerCase();
}

export function resolveTooltipCopy(parts: TooltipCopyParts): ResolvedTooltipCopy | null {
  const action = parts.action?.trim() ? parts.action.trim() : undefined;
  const shortcut = parts.shortcut?.trim() ? parts.shortcut.trim() : undefined;
  const consequence = parts.consequence?.trim() ? parts.consequence.trim() : undefined;
  const repeatsVisibleLabel =
    action !== undefined &&
    normalise(parts.visibleLabel) !== '' &&
    normalise(action) === normalise(parts.visibleLabel);
  const resolved: ResolvedTooltipCopy = {
    ...(action && !repeatsVisibleLabel ? { action } : {}),
    ...(shortcut ? { shortcut } : {}),
    ...(consequence ? { consequence } : {}),
  };
  return resolved.action || resolved.shortcut || resolved.consequence ? resolved : null;
}
