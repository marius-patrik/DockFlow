import type { ProjectItem } from '@dockflow/lib/github-projects';

/** Diacritics-insensitive multi-word filter over title/repo/state/values. */
export function filterProjectItems(items: ProjectItem[], query: string): ProjectItem[] {
  const terms = query
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (!terms.length) return [...items];
  return items.filter((item) => {
    const haystack = [
      item.content.title,
      item.content.repo ?? '',
      item.content.state,
      item.content.kind,
      ...item.fieldValues.map((value) => value.display),
      ...item.content.labels.map((label) => label.name),
      ...item.content.assignees.map((assignee) => assignee.login),
    ]
      .join(' ')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
