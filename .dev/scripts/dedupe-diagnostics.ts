/** Dedupe identical diagnostic lines across shards (a lib error is
 * reported by every shard that imports it); order preserved. */
export function dedupeDiagnostics(lines: string[]): string[] {
  const seen = new Set<string>();
  return lines.filter((l) => {
    if (!/error TS\d+/.test(l)) return true;
    if (seen.has(l)) return false;
    seen.add(l);
    return true;
  });
}
