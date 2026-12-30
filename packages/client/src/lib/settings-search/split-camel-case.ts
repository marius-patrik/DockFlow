/** "pinnedDockSize" -> "pinned Dock Size", "PDFZoom" -> "PDF Zoom". */
export function splitCamelCase(text: string): string {
  return text
    .replace(/([\p{Ll}\p{N}])([\p{Lu}])/gu, '$1 $2')
    .replace(/([\p{Lu}]+)([\p{Lu}][\p{Ll}])/gu, '$1 $2');
}
