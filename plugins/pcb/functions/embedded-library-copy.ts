/** Embedded copies of the named items, for project portability. */
export function embeddedLibraryCopy<T extends { libId: string }>(
  items: T[],
  libIds: string[],
): { embedded: T[]; missing: string[] } {
  const byId = new Map(items.map((item) => [item.libId, item]));
  const embedded: T[] = [];
  const missing: string[] = [];
  for (const libId of [...new Set(libIds)]) {
    const item = byId.get(libId);
    if (item) embedded.push(structuredClone(item));
    else missing.push(libId);
  }
  return { embedded, missing };
}
