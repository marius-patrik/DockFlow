/** Engineering value: 10k, 4.7u, 100n, 1meg, plain numbers. */
export function parseEngineeringValue(text: string): number | null {
  const match = text.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*(meg|[fpnumkKMG])?/);
  if (!match) return null;
  const scale: Record<string, number> = {
    f: 1e-15,
    p: 1e-12,
    n: 1e-9,
    u: 1e-6,
    m: 1e-3,
    k: 1e3,
    K: 1e3,
    M: 1e6,
    meg: 1e6,
    G: 1e9,
  };
  return Number(match[1]) * (match[2] ? (scale[match[2]] ?? 1) : 1);
}
