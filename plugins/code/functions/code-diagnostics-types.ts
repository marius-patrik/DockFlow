/** LSP diagnostic shapes the Problems panel renders (server
 * `lsp.diagnostics` result, declared here so the plugin never imports
 * the server or the router type). Positions are 0-based. */
export interface CodeDiagnostic {
  range: {
    start: { line: number; character: number };
    end?: { line: number; character: number } | undefined;
  };
  /** LSP severity: 1 error, 2 warning, 3 information, 4 hint. */
  severity: number;
  message: string;
  source?: string | undefined;
  code?: string | undefined;
}

export interface CodeDiagnosticFile {
  path: string;
  diagnostics: CodeDiagnostic[];
}

export interface CodeDiagnosticsResult {
  total: number;
  files: CodeDiagnosticFile[];
}

export type ProblemSeverityFilter = 'all' | 'error' | 'warning';
