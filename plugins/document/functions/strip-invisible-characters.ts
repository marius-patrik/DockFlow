/** Strip invisible editing characters for export/search normalisation. */
export function stripInvisibleCharacters(text: string): string {
  return text.replace(/\u00AD|\u200B|\u200C|\u200D|\uFEFF/g, '');
}
