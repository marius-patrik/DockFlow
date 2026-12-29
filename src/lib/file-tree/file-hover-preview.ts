import { formatPreviewSize } from './format-preview-size';

export interface FileHoverPreviewInput {
  name: string;
  path: string;
  type: 'file' | 'directory';
  size: number;
  modifiedAt: string;
  gitStatus?: string | undefined;
  tags?: readonly string[] | undefined;
  favourite?: boolean | undefined;
}

function gitStatusLabel(status: string): string {
  switch (status) {
    case 'M':
      return 'modified';
    case 'A':
      return 'added';
    case 'D':
      return 'deleted';
    case 'R':
      return 'renamed';
    case 'U':
      return 'untracked';
    case 'C':
      return 'conflicting';
    case '!':
      return 'ignored';
    default:
      return status;
  }
}

/**
 * Hover preview lines for a file/folder row: path, kind + size,
 * modified time, git state, tags and favourite mark. Pure so the
 * exact preview is unit-tested; the row renders the lines verbatim.
 */
export function fileHoverPreviewLines(input: FileHoverPreviewInput, locale: string): string[] {
  const lines = [input.path];
  const extension = input.name.includes('.')
    ? (input.name.split('.').pop() ?? '').toUpperCase()
    : '';
  if (input.type === 'directory') {
    lines.push('Folder');
  } else {
    lines.push(
      [extension ? `${extension} file` : 'File', formatPreviewSize(input.size)].join(' · '),
    );
  }
  const modified = new Date(input.modifiedAt);
  if (!Number.isNaN(modified.getTime())) {
    lines.push(
      `Modified ${new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(modified)}`,
    );
  }
  if (input.gitStatus) {
    lines.push(`Git: ${gitStatusLabel(input.gitStatus)}`);
  }
  if (input.tags && input.tags.length > 0) lines.push(`Tags: ${input.tags.join(', ')}`);
  if (input.favourite) lines.push('Favourite');
  return lines;
}
