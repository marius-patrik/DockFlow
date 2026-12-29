/** The toast action's visible label when plain text, else undefined. Pure. */
export function decisionActionLabel(actionProps: unknown): string | undefined {
  if (typeof actionProps !== 'object' || actionProps === null) return undefined;
  const children = (actionProps as { children?: unknown }).children;
  return typeof children === 'string' && children.trim() ? children : undefined;
}
