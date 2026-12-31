import type { DocumentStyle } from '@dockflow/lib/document/styles/document-styles';

/** Organizer export file content (Word Organizer equivalent). */
export function exportStylesJson(custom: DocumentStyle[]): string {
  return `${JSON.stringify({ version: 1, styles: custom }, null, 2)}\n`;
}
