/**
 * Whether the stored base covers every key the stack resolves. Every
 * activation writes a complete base; an incomplete one is a legacy or
 * pre-lazy-load record whose live values cannot be told apart from a
 * previous profile's leftovers.
 */
export function baseCoversResolved(
  base: Record<string, unknown>,
  resolved: Record<string, unknown>,
): boolean {
  return Object.keys(resolved).every((key) => key in base);
}
