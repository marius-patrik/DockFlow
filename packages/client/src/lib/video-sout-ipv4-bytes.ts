export function ipv4Bytes(ip: string): number[] {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255))
    return [127, 0, 0, 1];
  return parts;
}
