/** mhchem-flavoured: H2SO4 -> H_{2}SO_{4}, -> arrow, charges kept. */
export function expandChemicalNotation(source: string): string {
  return source
    .replace(/->/g, '\\to')
    .replace(/<=>/g, '\\rightleftharpoons')
    .replace(/([A-Za-z)\]])(\d+)/g, '$1_{$2}')
    .replace(/\^([+-]|\d+[+-])/g, '^{$1}');
}
