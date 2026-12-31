import type { TemplateConfig } from '@dockflow/lib/github-thread-discovery';
import { unquote } from './github-thread-discovery-unquote';

/** Parse `.github/ISSUE_TEMPLATE/config.yml` (blank issues + contact links). */
export function parseTemplateConfig(text: string): TemplateConfig {
  const config: TemplateConfig = { blankIssuesEnabled: true, contactLinks: [] };
  let link: { name: string; url: string; about: string } | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    const blank = line.match(/^blank_issues_enabled:\s*(true|false)\s*$/i);
    if (blank) config.blankIssuesEnabled = blank[1]?.toLowerCase() === 'true';
    const name = line.match(/^-\s+name:\s*(.*)$/);
    if (name) {
      link = { name: unquote(name[1] ?? ''), url: '', about: '' };
      config.contactLinks.push(link);
      continue;
    }
    if (!link) continue;
    const url = line.match(/^url:\s*(.*)$/);
    const about = line.match(/^about:\s*(.*)$/);
    if (url) link.url = unquote(url[1] ?? '');
    if (about) link.about = unquote(about[1] ?? '');
  }
  config.contactLinks = config.contactLinks.filter((entry) => entry.name && entry.url);
  return config;
}
