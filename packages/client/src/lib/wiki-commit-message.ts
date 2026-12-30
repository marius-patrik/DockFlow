/** Commit message github.com uses for wiki edits, kept recognisable. */
export function wikiCommitMessage(action: 'create' | 'update' | 'delete', title: string): string {
  if (action === 'create') return `Created ${title} (markdown)`;
  if (action === 'delete') return `Deleted ${title} (markdown)`;
  return `Updated ${title} (markdown)`;
}
