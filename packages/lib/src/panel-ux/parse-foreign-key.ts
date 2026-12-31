/** Parse a driver foreign-key reference (`schema.table(column)`). */
export function parseForeignKey(
  reference: string | null,
): { schema: string | null; table: string; column: string } | null {
  if (!reference) return null;
  const match = /^(?:([^.()]+)\.)?([^.()]+)\(([^()]+)\)$/.exec(reference.trim());
  if (!match) return null;
  return { schema: match[1] ?? null, table: match[2] as string, column: match[3] as string };
}
