/**
 * Named cell styles in OOXML (slice 15): definitions as
 * cellStyleXfs/cellStyles in xl/styles.xml plus cell xfId linkage
 * for assignments. ExcelJS writes direct formatting only, so export
 * post-processes its buffer with JSZip and import pre-parses the
 * same parts before ExcelJS reads values/direct formatting. The
 * exported helpers below are the minimal styles.xml primitives the
 * inject/parse passes share (.agents/notes/requirements/sheet-cell-styles.md).
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
