/** The toast action's click handler when callable, else undefined. Pure. */
export function decisionActionHandler(actionProps: unknown): (() => void) | undefined {
  if (typeof actionProps !== 'object' || actionProps === null) return undefined;
  const onClick = (actionProps as { onClick?: unknown }).onClick;
  return typeof onClick === 'function' ? (onClick as () => void) : undefined;
}
