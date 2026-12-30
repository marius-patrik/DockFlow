/** Pure rule: non-empty and every path is a Markdown file. */
export function isDocsOnly(files: string[]): boolean {
  return files.length > 0 && files.every((f) => f.toLowerCase().endsWith('.md'));
}
