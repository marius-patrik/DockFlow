/** Element-name histogram of an XML part. */
export function countXmlElements(xml: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const match of xml.matchAll(/<([A-Za-z_][\w:.-]*)(?:\s[^>]*)?\/?>/g)) {
    counts[match[1] ?? ''] = (counts[match[1] ?? ''] ?? 0) + 1;
  }
  return counts;
}
