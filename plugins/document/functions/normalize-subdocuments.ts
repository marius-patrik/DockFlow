import type { SubdocumentEntry } from '@dockflow/lib/document-types';

/** Master-document subdocument ops (§12); junk-tolerant list model. */
export function normalizeSubdocuments(value: unknown): SubdocumentEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: SubdocumentEntry[] = [];
  for (const entry of value.slice(0, 200)) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const path = typeof raw.path === 'string' ? raw.path.slice(0, 500) : '';
    const id = typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 64) : `sub-${out.length + 1}`;
    if (!path || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      path,
      title: typeof raw.title === 'string' ? raw.title.slice(0, 200) : path,
      expanded: raw.expanded !== false,
      locked: raw.locked === true,
    });
  }
  return out;
}
