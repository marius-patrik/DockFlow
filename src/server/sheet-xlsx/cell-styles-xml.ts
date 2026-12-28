/**
 * Minimal OOXML styles.xml helpers for named cell styles
 * (docs/plans/sheet-cell-styles.md). ExcelJS has no named-style API,
 * so definitions and cell linkage are read/written as styles.xml
 * `cellStyleXfs`/`cellStyles` plus `xfId` on `cellXfs` entries.
 */

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function unescapeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Inner XML of a top-level styles.xml section, or null when absent. */
export function sectionInner(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (match) return match[1] as string;
  if (new RegExp(`<${tag}(?:\\s[^>]*)?/>`).test(xml)) return '';
  return null;
}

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

export function attr(element: string, name: string): string | undefined {
  const match = new RegExp(`\\b${name}="([^"]*)"`).exec(element);
  return match ? unescapeXml(match[1] as string) : undefined;
}

export function setAttr(element: string, name: string, value: string): string {
  const pattern = new RegExp(`\\b${name}="[^"]*"`);
  if (pattern.test(element)) return element.replace(pattern, `${name}="${escapeXml(value)}"`);
  // Insert before the closing > or /> of the opening tag.
  return element.replace(
    /^<([A-Za-z]+)((?:\s[^>]*?)?)(\/?)>/,
    `<$1$2 ${name}="${escapeXml(value)}"$3>`,
  );
}

/** Worksheet file paths in workbook sheet order. */
export function worksheetPaths(workbookXml: string, relsXml: string): string[] {
  const relTargets = new Map<string, string>();
  for (const match of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(match[0], 'Id');
    const target = attr(match[0], 'Target');
    if (id && target) relTargets.set(id, target.replace(/^\/?xl\//, '').replace(/^\//, ''));
  }
  const paths: string[] = [];
  for (const match of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    const relId = attr(match[0], 'r:id');
    const target = relId ? relTargets.get(relId) : undefined;
    if (target) paths.push(target.startsWith('xl/') ? target : `xl/${target}`);
  }
  return paths;
}

export const BUILT_IN_NUM_FORMATS: Record<number, string> = {
  1: '0',
  2: '0.00',
  3: '#,##0',
  4: '#,##0.00',
  9: '0%',
  10: '0.00%',
  11: '0.00E+00',
  12: '# ?/?',
  13: '# ??/??',
  14: 'mm-dd-yy',
  15: 'd-mmm-yy',
  16: 'd-mmm',
  17: 'mmm-yy',
  18: 'h:mm AM/PM',
  19: 'h:mm:ss AM/PM',
  20: 'h:mm',
  21: 'h:mm:ss',
  22: 'm/d/yy h:mm',
  37: '#,##0 ;(#,##0)',
  38: '#,##0 ;[Red](#,##0)',
  39: '#,##0.00;(#,##0.00)',
  40: '#,##0.00;[Red](#,##0.00)',
  44: '_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)',
  45: 'mm:ss',
  46: '[h]:mm:ss',
  47: 'mmss.0',
  48: '##0.0E+0',
  49: '@',
};
