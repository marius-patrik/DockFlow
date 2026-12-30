import type { FileSearchClient, OmnibarIcon, OmnibarSuggestion } from './omnibar';

/**
 * Filename + ripgrep content matches from `files.search`, as suggestions
 * whose select opens the file. Empty query yields no suggestions (callers
 * prepend recent/open files themselves if wanted).
 */
export async function fileSearchSuggestions(
  client: FileSearchClient,
  query: string,
  openFile: (path: string) => void,
  limit = 12,
  icon?: OmnibarIcon,
): Promise<OmnibarSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const { results } = await client.files.search.query({ query: trimmed });
  return results.slice(0, limit).map((result) => ({
    id: `file:${result.path}:${result.line ?? 'name'}`,
    label: result.line ? `${result.path}:${result.line}` : result.path,
    description: result.line ? result.preview : undefined,
    icon,
    value: result.path,
    group: 'Files',
    onSelect: () => openFile(result.path),
  }));
}
