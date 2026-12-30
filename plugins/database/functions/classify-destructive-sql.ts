export interface DestructiveSql {
  destructive: boolean;
  /** e.g. "DROP TABLE users", "DELETE without WHERE" — named in the confirmation. */
  summary: string;
}

const stripNoise = (sql: string): string =>
  sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"(?:[^"]|"")*"/g, '""');

/** Classify SQL that destroys data/schema so the UI can confirm before running it. */
export function classifyDestructiveSql(sql: string): DestructiveSql {
  const cleaned = stripNoise(sql);
  for (const statement of cleaned.split(';')) {
    const text = statement.trim();
    if (!text) continue;
    const drop = /^drop\s+(table|database|schema|index|view)\s+(?:if\s+exists\s+)?([^\s(]+)?/i.exec(
      text,
    );
    if (drop)
      return {
        destructive: true,
        summary: `DROP ${drop[1]?.toUpperCase()}${drop[2] ? ` ${drop[2]}` : ''}`,
      };
    const truncate = /^truncate\s+(?:table\s+)?([^\s;(]+)?/i.exec(text);
    if (truncate)
      return { destructive: true, summary: `TRUNCATE${truncate[1] ? ` ${truncate[1]}` : ''}` };
    if (/^delete\s+from\b/i.test(text) && !/\bwhere\b/i.test(text))
      return { destructive: true, summary: 'DELETE without WHERE (all rows)' };
    if (/^update\b/i.test(text) && !/\bwhere\b/i.test(text))
      return { destructive: true, summary: 'UPDATE without WHERE (all rows)' };
    if (/^alter\s+table\b/i.test(text) && /\bdrop\s+column\b/i.test(text))
      return { destructive: true, summary: 'ALTER TABLE … DROP COLUMN' };
  }
  return { destructive: false, summary: '' };
}
