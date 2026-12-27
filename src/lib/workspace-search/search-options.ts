/** Shared workspace-search options (Search view, search editor, omnibar, MCP via files.*). */
export interface WorkspaceSearchOptions {
  caseSensitive?: boolean | undefined;
  wholeWord?: boolean | undefined;
  regex?: boolean | undefined;
  /** Comma-separated glob patterns, VS Code "files to include" syntax. */
  include?: string | undefined;
  /** Comma-separated glob patterns, VS Code "files to exclude" syntax. */
  exclude?: string | undefined;
  /** Honour .gitignore/.ignore (default true). */
  useIgnoreFiles?: boolean | undefined;
  followSymlinks?: boolean | undefined;
  maxResults?: number | undefined;
  /** Context lines around each content match, 0-10 (search editor). */
  contextLines?: number | undefined;
}

export interface SearchContextLine {
  line: number;
  preview: string;
}

export interface SearchMatchResult {
  path: string;
  line: number | null;
  preview: string;
  contextBefore?: SearchContextLine[];
  contextAfter?: SearchContextLine[];
}
