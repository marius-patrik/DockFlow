import type { DocumentVersion } from './backstage';

export function versionById(list: DocumentVersion[], id: string): DocumentVersion | null {
  return list.find((item) => item.id === id) ?? null;
}
