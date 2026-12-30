/** `@name` / `@email` mentions, lower-cased, de-duplicated. */
export function extractCadMentions(body: string): string[] {
  const found = body.match(/@[\w.+-]+(?:@[\w-]+(?:\.[\w-]+)+)?/g) ?? [];
  return [...new Set(found.map((m) => m.slice(1).toLowerCase()))].slice(0, 20);
}
