/** Inner XML of a top-level styles.xml section, or null when absent. */
export function sectionInner(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (match) return match[1] as string;
  if (new RegExp(`<${tag}(?:\\s[^>]*)?/>`).test(xml)) return '';
  return null;
}
