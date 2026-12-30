/** Parts as an array; tolerates a bare string / single object from storage. */
export function partsArray(parts: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(parts)) {
    return parts.filter(
      (part): part is Record<string, unknown> =>
        Boolean(part) && typeof part === 'object' && !Array.isArray(part),
    );
  }
  if (typeof parts === 'string' && parts) return [{ type: 'text', text: parts }];
  if (parts && typeof parts === 'object') return [parts as Record<string, unknown>];
  return [];
}
