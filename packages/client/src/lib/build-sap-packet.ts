import { ipv4Bytes } from './video-sout-ipv4-bytes';

/** RFC 2974 SAP packet: V=1, A=0 (IPv4 origin), T=deletion,
 * auth-length 0, message-id hash, origin, payload type, SDP. */
export function buildSapPacket(input: {
  sdp: string;
  originIp: string;
  deletion?: boolean;
  msgIdHash?: number;
}): Uint8Array {
  const payloadType = new TextEncoder().encode('application/sdp\0');
  const body = new TextEncoder().encode(input.sdp);
  const packet = new Uint8Array(8 + payloadType.length + body.length);
  packet[0] = (1 << 5) | (input.deletion ? 0b100 : 0);
  packet[1] = 0;
  const hash = (input.msgIdHash ?? 1) & 0xffff;
  packet[2] = hash >> 8;
  packet[3] = hash & 0xff;
  packet.set(ipv4Bytes(input.originIp), 4);
  packet.set(payloadType, 8);
  packet.set(body, 8 + payloadType.length);
  return packet;
}
