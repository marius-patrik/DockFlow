/** Insert pasted text between before/after with single-space joins. */
export function smartPasteSpacing(before: string, pasted: string, after: string): string {
  const core = pasted.trim();
  if (!core) return before + after;
  const lead = before && !/[\s([{“‘]$/.test(before) && !/^[,.;:!?%)\]}”’]/.test(core) ? ' ' : '';
  const trail = after && !/^[\s,.;:!?%)\]}”’]/.test(after) && !/[([{“‘]$/.test(core) ? ' ' : '';
  return before + lead + core + trail + after;
}
