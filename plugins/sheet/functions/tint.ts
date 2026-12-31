/** Mix a hex colour toward white by `amount` (0..1). */
export function tint(hex: string, amount: number): string {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const mix = (channel: number) =>
    Math.round(channel + (255 - channel) * amount)
      .toString(16)
      .padStart(2, '0');
  return `#${mix((n >> 16) & 255)}${mix((n >> 8) & 255)}${mix(n & 255)}`;
}
