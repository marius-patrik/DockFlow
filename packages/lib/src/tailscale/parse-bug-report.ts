/**
 * Parse `tailscale bugreport` output: the support identifier line
 * (`BUG-...`) plus any URL. Junk-tolerant, never throws.
 */
export function parseBugReport(text: string): { id: string | null; url: string | null } {
  const id = text.match(/BUG-[A-Za-z0-9-]+/)?.[0] ?? null;
  const url = text.match(/https:\/\/[^\s]+/)?.[0] ?? null;
  return { id, url };
}
