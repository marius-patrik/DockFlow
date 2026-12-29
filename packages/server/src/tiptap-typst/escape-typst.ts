/** Escape Typst markup specials in plain text. */
export function escapeTypst(text: string): string {
  return text.replace(/([\\#*_`$<>[\]@~])/g, '\\$1');
}
