export function bcd(byte: number): number | null {
  const hi = byte >> 4;
  const lo = byte & 0x0f;
  return hi > 9 || lo > 9 ? null : hi * 10 + lo;
}
