/**
 * WorkspaceEdit shapes + normalisation (LSP 3.17): both the legacy
 * `changes` map and `documentChanges` (TextDocumentEdit plus
 * create/rename/delete resource operations) collapse to one ordered
 * operation list the applyEdit broker executes, and a compact summary
 * agent tools return instead of raw edits.
 */

export interface LspPosition {
  line: number;
  character: number;
}

export interface LspRange {
  start: LspPosition;
  end: LspPosition;
}

export interface LspTextEdit {
  range: LspRange;
  newText: string;
}

export type WorkspaceEditOperation =
  | { kind: 'edit'; uri: string; edits: LspTextEdit[] }
  | { kind: 'create'; uri: string; overwrite?: boolean; ignoreIfExists?: boolean }
  | {
      kind: 'rename';
      oldUri: string;
      newUri: string;
      overwrite?: boolean;
      ignoreIfExists?: boolean;
    }
  | { kind: 'delete'; uri: string; recursive?: boolean; ignoreIfNotExists?: boolean };

export interface WorkspaceEditLike {
  changes?: Record<string, LspTextEdit[]>;
  documentChanges?: (
    | { textDocument: { uri: string; version?: number | null | undefined }; edits: LspTextEdit[] }
    | { kind: 'create'; uri: string; options?: { overwrite?: boolean; ignoreIfExists?: boolean } }
    | {
        kind: 'rename';
        oldUri: string;
        newUri: string;
        options?: { overwrite?: boolean; ignoreIfExists?: boolean } | undefined;
      }
    | {
        kind: 'delete';
        uri: string;
        options?: { recursive?: boolean; ignoreIfNotExists?: boolean } | undefined;
      }
  )[];
}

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

export interface WorkspaceEditSummary {
  files: number;
  edits: number;
  created: string[];
  renamed: { from: string; to: string }[];
  deleted: string[];
  paths: string[];
}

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

export function compareEditsDescending(a: LspTextEdit, b: LspTextEdit): number {
  return (
    b.range.start.line - a.range.start.line || b.range.start.character - a.range.start.character
  );
}
