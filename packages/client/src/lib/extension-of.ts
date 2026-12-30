/** Lowercase extension without the dot, query/hash stripped; '' when none. */
export function extensionOf(name: string): string {
  const clean = name.trim().split(/[?#]/)[0] ?? '';
  const base = clean.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}
