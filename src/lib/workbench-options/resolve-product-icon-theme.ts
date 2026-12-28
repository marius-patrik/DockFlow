/**
 * Effective product (UI) icon pack
 * (docs/plans/vscode-workbench-chrome-2.md):
 * `workbench.productIconTheme` `animated`/`static` wins over
 * `appearance.uiIconPack`; `default` (and junk) follows the UI pack,
 * which itself falls back to `animated`.
 */
export type ProductIconPack = 'animated' | 'static' | 'codicons';

export function resolveProductIconTheme(
  productIconTheme: unknown,
  uiIconPack: unknown,
): ProductIconPack {
  if (
    productIconTheme === 'animated' ||
    productIconTheme === 'static' ||
    productIconTheme === 'codicons'
  ) {
    return productIconTheme;
  }
  return uiIconPack === 'static' || uiIconPack === 'codicons' ? uiIconPack : 'animated';
}
