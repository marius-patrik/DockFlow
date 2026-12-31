export function unescapeColumnName(name: string): string {
  return name.replace(/'([[\]@#'])/g, '$1').trim();
}
