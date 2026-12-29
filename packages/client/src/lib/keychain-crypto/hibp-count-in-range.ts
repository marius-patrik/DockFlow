/** Count occurrences of `suffix` in a HIBP range response body. */
export function hibpCountInRange(rangeBody: string, suffix: string): number {
  for (const line of rangeBody.split('\n')) {
    const [candidate, count = ''] = line.trim().split(':');
    if (candidate === suffix) return Number.parseInt(count, 10) || 0;
  }
  return 0;
}
