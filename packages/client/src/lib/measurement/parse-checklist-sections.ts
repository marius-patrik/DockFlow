export interface ChecklistSection {
  title: string;
  checked: number;
  open: number;
}

/** Split a checklist markdown file into its `## ` sections with box counts. */
export function parseChecklistSections(markdown: string): ChecklistSection[] {
  return markdown
    .split(/^## /m)
    .slice(1)
    .map((part) => ({
      title: part.split('\n')[0]?.trim() ?? '',
      checked: part.split('- [x]').length - 1,
      open: part.split('- [ ]').length - 1,
    }));
}
