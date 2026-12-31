import type { WikiHistoryEntry } from '@dockflow/lib/github-wiki';

/**
 * Parse `git log --format=%H%x1f%an%x1f%ae%x1f%aI%x1f%s%x1e`
 * output (unit/record separators, so messages may contain anything
 * except a newline, which %s already strips).
 */
export function parseWikiHistory(output: string): WikiHistoryEntry[] {
  return output
    .split('\x1e')
    .map((record) => record.replace(/^\n+/, ''))
    .filter((record) => record.trim())
    .map((record) => {
      const [sha = '', author = '', email = '', date = '', message = ''] = record.split('\x1f');
      return { sha: sha.trim(), author, email, date, message };
    })
    .filter((entry) => /^[0-9a-f]{7,64}$/i.test(entry.sha));
}
