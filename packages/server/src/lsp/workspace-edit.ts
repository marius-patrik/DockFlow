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

export interface WorkspaceEditSummary {
  files: number;
  edits: number;
  created: string[];
  renamed: { from: string; to: string }[];
  deleted: string[];
  paths: string[];
}
