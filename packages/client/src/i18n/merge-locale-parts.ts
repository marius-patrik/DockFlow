/**
 * Deep-merge locale part objects (packages/client/src/i18n/<lang>/part-*.ts) into the
 * single resource bundle i18next registers. Parts split large
 * namespaces (repository/document/music) across files, so plain spread
 * would drop earlier subtrees; later parts win on leaf conflicts,
 * matching duplicate-key semantics in the original single literal.
 */
export function mergeLocaleParts(...parts: Record<string, unknown>[]): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const part of parts) {
    for (const [key, value] of Object.entries(part)) {
      const existing = merged[key];
      if (
        existing !== null &&
        typeof existing === 'object' &&
        value !== null &&
        typeof value === 'object'
      ) {
        merged[key] = mergeLocaleParts(
          existing as Record<string, unknown>,
          value as Record<string, unknown>,
        );
      } else {
        merged[key] = value;
      }
    }
  }
  return merged;
}
