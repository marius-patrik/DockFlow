/**
 * Parse a column's foreign-key label (`other_table(other_column)`,
 * as every engine driver reports it) into its target for the ER
 * diagram (UX checklist §20 Database). Returns null when the label
 * carries no target table.
 */
export function parseForeignKey(
  label: string | null,
): { table: string; column: string | null } | null {
  if (!label) return null;
  const match = /^\s*"?([^"(]+?)"?\s*(?:\(\s*"?([^")]+?)"?\s*\))?\s*$/.exec(label);
  if (!match?.[1]) return null;
  const table = match[1].split('.').pop()?.trim() ?? '';
  if (!table) return null;
  return { table, column: match[2]?.trim() || null };
}
