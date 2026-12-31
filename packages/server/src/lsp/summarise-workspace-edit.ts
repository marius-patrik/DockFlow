import type { WorkspaceEditLike, WorkspaceEditSummary } from './workspace-edit';
import { workspaceEditOperations } from './workspace-edit-operations';

/** Compact summary with workspace-relative paths for agent tools. */
export function summariseWorkspaceEdit(
  edit: WorkspaceEditLike | null | undefined,
  toPath: (uri: string) => string,
): WorkspaceEditSummary {
  const summary: WorkspaceEditSummary = {
    files: 0,
    edits: 0,
    created: [],
    renamed: [],
    deleted: [],
    paths: [],
  };
  const paths = new Set<string>();
  for (const operation of workspaceEditOperations(edit)) {
    if (operation.kind === 'edit') {
      summary.files++;
      summary.edits += operation.edits.length;
      paths.add(toPath(operation.uri));
    } else if (operation.kind === 'create') {
      summary.created.push(toPath(operation.uri));
      paths.add(toPath(operation.uri));
    } else if (operation.kind === 'rename') {
      summary.renamed.push({ from: toPath(operation.oldUri), to: toPath(operation.newUri) });
      paths.add(toPath(operation.newUri));
    } else {
      summary.deleted.push(toPath(operation.uri));
      paths.add(toPath(operation.uri));
    }
  }
  summary.paths = [...paths];
  return summary;
}
