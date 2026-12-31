import { API_DOCS, type ApiDocEntry } from './scripting-catalogue';

export function searchApiDocs(query: string): ApiDocEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return API_DOCS;
  return API_DOCS.filter(
    (entry) =>
      entry.path.toLowerCase().includes(needle) ||
      entry.description.toLowerCase().includes(needle) ||
      entry.kind.includes(needle),
  );
}
