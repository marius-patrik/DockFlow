/** Installed pdfjs-dist asset dirs, resolved from this module. */
export function pdfjsAssetUrl(dir: string): string {
  // pdf.js under Bun/Node reads these as filesystem paths.
  return new URL(`../../../node_modules/pdfjs-dist/${dir}/`, import.meta.url).pathname;
}
