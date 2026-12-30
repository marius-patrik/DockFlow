import { embeddedIpv4 } from './upstream-url-embedded-ipv4';

/**
 * Every IPv4 address embedded in an IPv6 literal, across all transition
 * forms. Each inherits the IPv4 policy, so `::127.0.0.1`,
 * `2002:7f00:1::` (6to4) and friends classify exactly like 127.0.0.1.
 */
export function embeddedIpv4Addresses(h: number[]): string[] {
  const [a, b] = h as [number, number, ...number[]];
  const tail = embeddedIpv4(h);
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
  // (excluding :: and ::1, handled as unspecified/loopback directly).
  if (h.slice(0, 5).every((value) => value === 0) && (h[5] === 0xffff || h[5] === 0)) {
    return [tail];
  }
  // NAT64 well-known 64:ff9b::/96 and local-use 64:ff9b:1::/48
  // (RFC 6052 embedding: v4 in the last 32 bits for /96; for the /48
  // local prefix the v4 sits in hextets 3-4 with the u-octet at bits
  // 64-71 — check both positions, either may be the routed target).
  if (a === 0x64 && b === 0xff9b) {
    if (h.slice(2, 6).every((value) => value === 0)) return [tail];
    if (h[2] === 1) {
      const hi = h[3] as number;
      const lo = h[4] as number;
      return [tail, `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`];
    }
  }
  // 6to4 2002::/16 embeds an IPv4 in hextets 1-2.
  if (a === 0x2002) {
    return [`${b >> 8}.${b & 0xff}.${(h[2] as number) >> 8}.${(h[2] as number) & 0xff}`];
  }
  // Teredo 2001:0000::/32: server IPv4 in hextets 2-3, client IPv4
  // XORed with 0xffffffff in hextets 6-7.
  if (a === 0x2001 && b === 0) {
    const serverHi = h[2] as number;
    const serverLo = h[3] as number;
    const clientHi = (h[6] as number) ^ 0xffff;
    const clientLo = (h[7] as number) ^ 0xffff;
    return [
      `${serverHi >> 8}.${serverHi & 0xff}.${serverLo >> 8}.${serverLo & 0xff}`,
      `${clientHi >> 8}.${clientHi & 0xff}.${clientLo >> 8}.${clientLo & 0xff}`,
    ];
  }
  return [];
}
