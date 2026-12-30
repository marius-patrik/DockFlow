import type { PlacedSymbol } from './schematic';
import type { SupplierLink } from './schematic-fields';
import { symbolFieldValue } from './symbol-field-value';

/** Datasheet + supplier search links from MPN/supplier fields (search hooks). */
export function supplierLinks(symbol: PlacedSymbol): SupplierLink[] {
  const links: SupplierLink[] = [];
  const datasheet = symbol.datasheet?.trim();
  if (datasheet && /^https?:\/\//i.test(datasheet)) {
    links.push({ label: 'Datasheet', url: datasheet });
  }
  const mpn = symbolFieldValue(symbol, 'MPN').trim();
  const lcsc = symbolFieldValue(symbol, 'LCSC').trim();
  if (mpn) {
    const query = encodeURIComponent(mpn);
    links.push(
      {
        label: `DigiKey: ${mpn}`,
        url: `https://www.digikey.com/en/products/result?keywords=${query}`,
      },
      { label: `Mouser: ${mpn}`, url: `https://www.mouser.com/Search/Refine?Keyword=${query}` },
      { label: `LCSC: ${mpn}`, url: `https://www.lcsc.com/search?q=${query}` },
    );
  }
  if (lcsc && lcsc !== mpn) {
    links.push({
      label: `LCSC part ${lcsc}`,
      url: `https://www.lcsc.com/search?q=${encodeURIComponent(lcsc)}`,
    });
  }
  return links;
}
