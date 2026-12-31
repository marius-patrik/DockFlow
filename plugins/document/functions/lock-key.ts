export function lockKey(region: string, blockId: string): string {
  return `${region}:${blockId}`;
}
