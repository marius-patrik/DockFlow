/** Search-editor document spec (VS Code §10): one editor tab's query. */
export interface SearchEditorSpec {
  query: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
  /** Comma-separated glob patterns, VS Code "files to include" syntax. */
  include: string;
  /** Comma-separated glob patterns, VS Code "files to exclude" syntax. */
  exclude: string;
  /** Context lines shown around each match, 0-10. */
  contextLines: number;
}
