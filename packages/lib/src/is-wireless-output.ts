export function isWirelessOutput(label: string): boolean {
  return /bluetooth|airpods|buds|wireless|airplay|cast/i.test(label);
}
