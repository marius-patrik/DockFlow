import type { CodeDiagnosticFile, ProblemSeverityFilter } from './code-diagnostics-types';

/** Problems panel filtering: severity ceiling plus a case-insensitive
 * text match over the file path and the diagnostic message; files
 * left with no diagnostics drop out. */
export function filterProblemFiles(
  files: CodeDiagnosticFile[],
  filter: ProblemSeverityFilter,
  search: string,
): CodeDiagnosticFile[] {
  const needle = search.trim().toLowerCase();
  const maxSeverity = filter === 'error' ? 1 : filter === 'warning' ? 2 : 4;
  return files
    .map((file) => ({
      path: file.path,
      diagnostics: file.diagnostics.filter(
        (item) =>
          item.severity <= maxSeverity &&
          (!needle ||
            file.path.toLowerCase().includes(needle) ||
            item.message.toLowerCase().includes(needle)),
      ),
    }))
    .filter((file) => file.diagnostics.length > 0);
}
