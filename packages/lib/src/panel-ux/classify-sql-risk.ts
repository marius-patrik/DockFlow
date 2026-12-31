export interface SqlRisk {
  level: 'read' | 'write' | 'destructive';
  /** Uppercase statement verbs found, in order, deduplicated. */
  verbs: string[];
  /** Why it is destructive, e.g. `DELETE without WHERE`; empty otherwise. */
  reasons: string[];
}

const WRITE_VERBS = new Set([
  'INSERT',
  'UPDATE',
  'DELETE',
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'GRANT',
  'REVOKE',
  'REPLACE',
  'MERGE',
  'VACUUM',
  'REINDEX',
]);

/** Remove string literals, quoted identifiers and comments so keywords
 * inside them never classify a statement. */
function stripLiterals(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""')
    .replace(/`(?:[^`]|``)*`/g, '``')
    .replace(/\$\$[\s\S]*?\$\$/g, '$$');
}

/**
 * Classify SQL for the Database panel's destructive-confirmation gate
 * (UX checklist §20 Database, TODO row 61): DROP/TRUNCATE always, and
 * DELETE/UPDATE without a WHERE clause, are destructive; other writes
 * are write; everything else reads. Multi-statement input takes the
 * highest level found.
 */
export function classifySqlRisk(sql: string): SqlRisk {
  const verbs: string[] = [];
  const reasons: string[] = [];
  let level: SqlRisk['level'] = 'read';
  for (const statement of stripLiterals(sql).split(';')) {
    const words = statement.toUpperCase().match(/[A-Z]+/g) ?? [];
    const verb = words.find((word) => word !== 'EXPLAIN' && word !== 'ANALYZE');
    if (!verb) continue;
    // A CTE body can hide a write; a plain SELECT naming a column
    // `update` cannot, so only WITH statements scan every word.
    const found =
      verb === 'WITH'
        ? words.filter((word) => WRITE_VERBS.has(word))
        : WRITE_VERBS.has(verb)
          ? [verb]
          : [];
    for (const word of [verb, ...found]) {
      if (!verbs.includes(word)) verbs.push(word);
    }
    const hasWhere = (words as string[]).includes('WHERE');
    for (const word of found) {
      if (word === 'DROP' || word === 'TRUNCATE') {
        reasons.push(`${word} removes data or schema`);
      } else if ((word === 'DELETE' || word === 'UPDATE') && !hasWhere) {
        reasons.push(`${word} without WHERE affects every row`);
      }
    }
    if (reasons.length > 0) level = 'destructive';
    else if (found.length > 0 && level === 'read') level = 'write';
  }
  return { level, verbs, reasons: [...new Set(reasons)] };
}
