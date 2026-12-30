/** Split a section's inner XML into its top-level child elements. */
export function splitChildren(inner: string, tag: string): string[] {
  const children: string[] = [];
  const pattern = new RegExp(
    `<${tag}(?:\\s[^>]*)?/>|<${tag}(?:\\s[^>]*)?>[\\s\\S]*?</${tag}>`,
    'g',
  );
  for (const match of inner.matchAll(pattern)) children.push(match[0]);
  return children;
}
