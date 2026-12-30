/** "en, cs ,sk" → ['en','cs','sk'] (deduped, lowercased, capped). */
export function parseLanguageOrder(raw: string): string[] {
  const seen = new Set<string>();
  const order: string[] = [];
  for (const part of raw.split(/[,\s]+/)) {
    const code = part.trim().toLowerCase();
    if (code && /^[a-z]{2,3}(-[a-z0-9]+)?$/.test(code) && !seen.has(code)) {
      seen.add(code);
      order.push(code);
    }
  }
  return order.slice(0, 12);
}
