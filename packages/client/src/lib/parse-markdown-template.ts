import type { GitHubTemplate } from '@dockflow/lib/github-thread-discovery';
import { splitList } from './github-thread-discovery-split-list';
import { unquote } from './github-thread-discovery-unquote';

/** Parse `key: value` frontmatter lines of a markdown template. */
export function parseMarkdownTemplate(path: string, text: string): GitHubTemplate {
  const fallbackName =
    path
      .split('/')
      .pop()
      ?.replace(/\.(md|markdown)$/i, '') ?? path;
  let body = text;
  const meta = new Map<string, string>();
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (frontmatter) {
    body = text.slice(frontmatter[0].length);
    for (const line of (frontmatter[1] ?? '').split(/\r?\n/)) {
      const match = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
      if (match?.[1]) meta.set(match[1].toLowerCase(), unquote(match[2] ?? ''));
    }
  }
  return {
    path,
    name: meta.get('name') || fallbackName,
    description: meta.get('about') || meta.get('description') || '',
    title: meta.get('title') ?? '',
    labels: splitList(meta.get('labels') ?? ''),
    assignees: splitList(meta.get('assignees') ?? ''),
    body: body.trim(),
    fields: [],
    form: false,
  };
}
