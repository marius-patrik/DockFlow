/**
 * Every workspace id a tool input names, at any depth (database.md
 * §22 workspace binding): top-level `workspaceId`, nested objects and
 * arrays of objects (e.g. ownership-transfer lists) all count, so a
 * bound token cannot smuggle a second workspace past the gate inside
 * a nested field. Non-string values are returned stringified so they
 * fail the equality check instead of being silently skipped.
 */
export function extractWorkspaceIds(input: unknown): string[] {
  const found: string[] = [];
  const stack: { value: unknown; depth: number }[] = [{ value: input, depth: 0 }];
  let visited = 0;
  while (stack.length > 0 && visited < 10_000) {
    const entry = stack.pop();
    if (!entry || entry.depth > 12) continue;
    visited += 1;
    const { value, depth } = entry;
    if (Array.isArray(value)) {
      for (const item of value) stack.push({ value: item, depth: depth + 1 });
      continue;
    }
    if (!value || typeof value !== 'object') continue;
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'workspaceId' || key === 'workspace_id') {
        found.push(typeof child === 'string' ? child : String(child));
      } else {
        stack.push({ value: child, depth: depth + 1 });
      }
    }
  }
  return found;
}
