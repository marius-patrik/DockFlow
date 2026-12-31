export function pushRecentSymbol(recents: string[], char: string): string[] {
  if (!char) return recents;
  return [char, ...recents.filter((c) => c !== char)].slice(0, 24);
}
