import type { WorkspaceEditLike, WorkspaceEditOperation } from './workspace-edit';

export function workspaceEditOperations(
  edit: WorkspaceEditLike | null | undefined,
): WorkspaceEditOperation[] {
  if (!edit) return [];
  const operations: WorkspaceEditOperation[] = [];
  for (const change of edit.documentChanges ?? []) {
    if ('textDocument' in change) {
      operations.push({ kind: 'edit', uri: change.textDocument.uri, edits: change.edits ?? [] });
    } else if (change.kind === 'create') {
      operations.push({ kind: 'create', uri: change.uri, ...change.options });
    } else if (change.kind === 'rename') {
      operations.push({
        kind: 'rename',
        oldUri: change.oldUri,
        newUri: change.newUri,
        ...change.options,
      });
    } else if (change.kind === 'delete') {
      operations.push({ kind: 'delete', uri: change.uri, ...change.options });
    }
  }
  for (const [uri, edits] of Object.entries(edit.changes ?? {})) {
    operations.push({ kind: 'edit', uri, edits });
  }
  return operations;
}
