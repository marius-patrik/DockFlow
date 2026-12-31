export function embeddedIpv4(hextets: number[]): string {
  const hi = hextets[6] as number;
  const lo = hextets[7] as number;
  return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
}
