/** Parse "CWE-79, cwe-89  CWE-352" into canonical CWE ids, deduped. */
export function parseCweIds(text: string): string[] {
  const ids = new Set<string>();
  for (const match of text.matchAll(/cwe-(\d{1,6})/gi)) ids.add(`CWE-${match[1]}`);
  return [...ids].slice(0, 20);
}
