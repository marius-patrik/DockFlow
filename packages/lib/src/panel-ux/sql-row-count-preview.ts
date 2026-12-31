export interface SqlRowCountPreview {
  /** Target table as written, e.g. `public.users`. */
  table: string;
  /** Read-only count query naming exactly that table. */
  countSql: string;
}

const IDENT = String.raw`(?:"(?:[^"]|"")+"|\`(?:[^\`]|\`\`)+\`|\[[^\]]+\]|[A-Za-z_][\w$]*)`;
const QUALIFIED = String.raw`${IDENT}(?:\s*\.\s*${IDENT})?`;
const TARGET_PATTERNS = [
  new RegExp(String.raw`\bDELETE\s+FROM\s+(${QUALIFIED})`, 'gi'),
  new RegExp(String.raw`\bUPDATE\s+(?:ONLY\s+)?(${QUALIFIED})`, 'gi'),
  new RegExp(String.raw`\bTRUNCATE\s+(?:TABLE\s+)?(${QUALIFIED}(?:\s*,\s*${QUALIFIED})*)`, 'gi'),
  new RegExp(
    String.raw`\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?(${QUALIFIED}(?:\s*,\s*${QUALIFIED})*)`,
    'gi',
  ),
];

/** Unquote one identifier part; null when it is not a plain identifier. */
function unquote(part: string): string | null {
  const trimmed = part.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/""/g, '"');
  }
  if (trimmed.startsWith('`') && trimmed.endsWith('`')) {
    return trimmed.slice(1, -1).replace(/``/g, '`');
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) return trimmed.slice(1, -1);
  return /^[A-Za-z_][\w$]*$/.test(trimmed) ? trimmed : null;
}

function quote(part: string, engine: 'postgres' | 'mysql' | 'sqlite'): string {
  return engine === 'mysql' ? `\`${part.replace(/`/g, '``')}\`` : `"${part.replace(/"/g, '""')}"`;
}

/**
 * Row-count preview targets for destructive SQL (UX checklist §20
 * Database, TODO row 61): every table a DELETE/UPDATE/TRUNCATE/DROP
 * TABLE names, with a read-only `count(*)` query the confirm dialog
 * runs first so it can say how many rows are at stake. Comments and
 * string literals never name a table; identifiers are re-quoted per
 * engine, so nothing from the input reaches the count query raw.
 */
export function sqlRowCountPreview(
  sql: string,
  engine: 'postgres' | 'mysql' | 'sqlite',
): SqlRowCountPreview[] {
  const cleaned = sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''");
  const previews: SqlRowCountPreview[] = [];
  for (const pattern of TARGET_PATTERNS) {
    for (const match of cleaned.matchAll(pattern)) {
      for (const target of (match[1] ?? '').split(',')) {
        const parts = target.split('.').map(unquote);
        if (parts.length === 0 || parts.some((part) => !part)) continue;
        const table = parts.join('.');
        if (previews.some((preview) => preview.table === table)) continue;
        const quoted = parts.map((part) => quote(part as string, engine)).join('.');
        previews.push({ table, countSql: `select count(*) as total from ${quoted}` });
      }
    }
  }
  return previews;
}
