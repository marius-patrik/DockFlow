import type { LspTextEdit } from './workspace-edit';

export function compareEditsDescending(a: LspTextEdit, b: LspTextEdit): number {
  return (
    b.range.start.line - a.range.start.line || b.range.start.character - a.range.start.character
  );
}
