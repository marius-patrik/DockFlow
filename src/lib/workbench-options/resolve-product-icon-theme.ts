/**
 * Effective product (UI) icon pack
 * (docs/plans/vscode-workbench-chrome-2.md):
 * `workbench.productIconTheme` `animated`/`static` wins over
 * `appearance.uiIconPack`; `default` (and junk) follows the UI pack,
 * which itself falls back to `animated`.
 */
export type ProductIconPack = 'animated' | 'static';

export function resolveProductIconTheme(
  productIconTheme: unknown,
  uiIconPack: unknown,
): ProductIconPack {
  if (productIconTheme === 'animated' || productIconTheme === 'static') {
    return productIconTheme;
  }
  return uiIconPack === 'static' ? 'static' : 'animated';
}
