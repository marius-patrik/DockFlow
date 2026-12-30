import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * User snippets (VS Code `workbench.action.configureSnippets`): pure
 * parser for the VS Code `.code-snippets` format —
 * `{ "Name": { prefix, body, description, scope } }` where prefix is
 * a string or list, body a string or list of lines, and scope an
 * optional comma-separated language list. Junk yields no snippets,
 * never a throw.
 */
export interface CodeSnippet {
  name: string;
  prefixes: string[];
  /** Monaco snippet syntax ($1, ${2:placeholder}, $0), lines joined. */
  body: string;
  description: string;
  /** Language ids the snippet applies to; empty = every language. */
  scope: string[];
}

function stringList(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value] : [];
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === 'string' && entry !== '');
  }
  return [];
}

export function parseCodeSnippets(text: string | null): CodeSnippet[] {
  if (!text) return [];
  let parsed: unknown;
  try {
    const stripped = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    parsed = JSON.parse(stripped);
  } catch (error) {
    ignoreCaughtError('parse code snippets', error, 'a non-JSON snippet file reads as no snippets');
    return [];
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return [];
  const snippets: CodeSnippet[] = [];
  for (const [name, raw] of Object.entries(parsed)) {
    if (typeof raw !== 'object' || raw === null) continue;
    const entry = raw as Record<string, unknown>;
    const prefixes = stringList(entry.prefix);
    const body = stringList(entry.body).join('\n');
    if (prefixes.length === 0 || !body) continue;
    snippets.push({
      name,
      prefixes,
      body,
      description: typeof entry.description === 'string' ? entry.description : name,
      scope:
        typeof entry.scope === 'string'
          ? entry.scope
              .split(',')
              .map((language) => language.trim())
              .filter(Boolean)
          : [],
    });
  }
  return snippets;
}

/** Template written when the workspace has no snippets file yet. */
export const SNIPPETS_TEMPLATE = `{
  // User snippets for this workspace (VS Code .code-snippets format).
  // Type a prefix in the editor and accept the suggestion to expand it.
  "Console log": {
    "prefix": "clog",
    "body": ["console.log($1);", "$0"],
    "description": "Log to console"
  }
}
`;

export const SNIPPETS_PATH = '.vscode/dockflow.code-snippets';
