/** Join the halves left by a cut without doubled or missing spaces. */
export function smartCutSpacing(before: string, after: string): string {
  if (!before || !after) return before + after;
  if (/\s$/.test(before) && /^\s/.test(after)) return before + after.replace(/^\s+/, '');
  if (!/\s$/.test(before) && !/^[\s,.;:!?]/.test(after)) return `${before} ${after}`;
  return before + after;
}
