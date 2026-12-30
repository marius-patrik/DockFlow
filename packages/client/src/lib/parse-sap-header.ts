export function parseSapHeader(packet: Uint8Array): {
  version: number;
  deletion: boolean;
  msgIdHash: number;
  originIp: string;
  payloadType: string;
  sdp: string;
} | null {
  if (packet.length < 9) return null;
  const rest = new TextDecoder().decode(packet.subarray(8));
  const split = rest.indexOf('\0');
  if (split < 0) return null;
  return {
    version: packet[0]! >> 5,
    deletion: (packet[0]! & 0b100) !== 0,
    msgIdHash: (packet[2]! << 8) | packet[3]!,
    originIp: [...packet.subarray(4, 8)].join('.'),
    payloadType: rest.slice(0, split),
    sdp: rest.slice(split + 1),
  };
}
