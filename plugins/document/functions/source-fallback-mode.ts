/**
 * Source mode a text document falls back to when the pandoc
 * conversion for the WYSIWYG editor is unavailable (binary missing
 * on the host): the file still opens as editable source instead of
 * failing to open. Binary/office formats have no source fallback.
 */
export function sourceFallbackMode(ext: string): 'markdown' | 'typst' | 'latex' | null {
  switch (ext) {
    case 'md':
    case 'markdown':
    case 'txt':
      return 'markdown';
    case 'typ':
      return 'typst';
    case 'tex':
      return 'latex';
    default:
      return null;
  }
}
