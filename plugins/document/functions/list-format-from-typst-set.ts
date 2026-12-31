import { BULLET_STYLES, type ListFormat, NUMBER_FORMATS } from './list-format';

/** Inverse of typstListSetRule for the serializer's own output. */
export function listFormatFromTypstSet(rule: string): Partial<ListFormat> | null {
  const bullet = /^#set list\(marker: \[(.*)\]\)$/.exec(rule.trim());
  if (bullet) {
    const symbol = bullet[1] ?? '';
    if (symbol === '') return { bulletStyle: 'none', bulletSymbol: null };
    const known = BULLET_STYLES.find((entry) => entry.symbol === symbol);
    return known
      ? { bulletStyle: known.id, bulletSymbol: null }
      : { bulletStyle: null, bulletSymbol: symbol };
  }
  const enumeration = /^#set enum\((.*)\)$/.exec(rule.trim());
  if (enumeration) {
    const body = enumeration[1] ?? '';
    const numbering = /numbering: "([^"]+)"/.exec(body)?.[1];
    const start = /start: (\d+)/.exec(body)?.[1];
    const multilevel = numbering === '1.1.' && /full: true/.test(body);
    const format = NUMBER_FORMATS.find((entry) => entry.typst === numbering);
    return {
      numberFormat: multilevel ? null : (format?.id ?? null),
      multilevel,
      start: start ? Number(start) : null,
    };
  }
  return null;
}
