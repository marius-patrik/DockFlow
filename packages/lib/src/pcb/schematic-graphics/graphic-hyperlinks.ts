import type { Schematic } from '@dockflow/lib/pcb/schematic';

export function graphicHyperlinks(
  schematic: Schematic,
): Array<{ uuid: string; href: string; text: string }> {
  const links: Array<{ uuid: string; href: string; text: string }> = [];
  const scan = (uuid: string, text: string, href?: string) => {
    if (href) links.push({ uuid, href, text });
    for (const match of text.matchAll(/https?:\/\/[^\s)"]+/g)) {
      if (match[0] !== href) links.push({ uuid, href: match[0], text });
    }
  };
  for (const g of schematic.graphics) {
    if (g.kind === 'text' || g.kind === 'text_box') scan(g.uuid, g.text, g.href);
    if (g.kind === 'table') for (const cell of g.cells) scan(g.uuid, cell.text, cell.href);
  }
  for (const symbol of schematic.symbols) {
    if (symbol.datasheet && /^https?:\/\//.test(symbol.datasheet)) {
      links.push({ uuid: symbol.uuid, href: symbol.datasheet, text: symbol.reference });
    }
  }
  return links;
}
