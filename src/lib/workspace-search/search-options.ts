/** Shared workspace-search options (Search view, search editor, omnibar, MCP via files.*). */
export interface WorkspaceSearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  regex?: boolean;
  /** Comma-separated glob patterns, VS Code "files to include" syntax. */
  include?: string;
  /** Comma-separated glob patterns, VS Code "files to exclude" syntax. */
  exclude?: string;
  /** Honour .gitignore/.ignore (default true). */
  useIgnoreFiles?: boolean;
  followSymlinks?: boolean;
  maxResults?: number;
  /** Context lines around each content match, 0-10 (search editor). */
  contextLines?: number;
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
