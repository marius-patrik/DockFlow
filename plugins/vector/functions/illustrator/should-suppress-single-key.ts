/** Single-key tool switching is suppressed while typing. */
export function shouldSuppressSingleKey(target: {
  tagName?: string;
  isContentEditable?: boolean;
}): boolean {
  return (
    target.isContentEditable === true ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName ?? '')
  );
}
