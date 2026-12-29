export function unescapeTypst(text: string): string {
  return text.replace(/\\([\\#*_`$<>[\]@~"'])/g, '$1');
}
