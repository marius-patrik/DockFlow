import type { VectorDocument } from '../model';

export function setPersistentLibrary(
  doc: VectorDocument,
  name: string,
  persistent: boolean,
): VectorDocument {
  const current = new Set(doc.persistentSwatchLibraries ?? []);
  if (persistent) current.add(name);
  else current.delete(name);
  return { ...doc, persistentSwatchLibraries: [...current] };
}
