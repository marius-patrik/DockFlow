import type { SapSession } from './video-streaming';

/** Parse an SAP-carried SDP announcement (one or more sessions). */
export function parseSapAnnouncement(text: string): SapSession[] {
  const sessions: SapSession[] = [];
  let name = '';
  let address = '';
  let media: { kind: string; port: number; payload: number | null } | null = null;
  let codec: string | null = null;
  let clockRate: number | null = null;
  let channels: number | null = null;
  const flush = () => {
    if (media && address) {
      sessions.push({
        name: name || 'SAP session',
        address,
        port: media.port,
        media: media.kind,
        codec,
        payloadType: media.payload,
        clockRate,
        channels,
        url: `rtp://${address}:${media.port}`,
      });
    }
    name = '';
    address = '';
    media = null;
    codec = null;
    clockRate = null;
    channels = null;
  };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('v=')) flush();
    else if (line.startsWith('s=')) name = line.slice(2).trim();
    else if (line.startsWith('c=')) {
      const parts = line.slice(2).split(/\s+/);
      address = (parts[2] ?? '').split('/')[0] ?? '';
    } else if (line.startsWith('m=')) {
      const parts = line.slice(2).split(/\s+/);
      media = {
        kind: parts[0] ?? '',
        port: Number((parts[1] ?? '').split('/')[0]) || 0,
        payload: parts[3] !== undefined ? Number(parts[3]) : null,
      };
    } else if (line.startsWith('a=rtpmap:')) {
      const match = line.match(/^a=rtpmap:(\d+)\s+([^/\s]+)(?:\/(\d+))?(?:\/(\d+))?/);
      if (match) {
        codec = match[2] ?? '';
        clockRate = match[3] ? Number(match[3]) : null;
        channels = match[4] ? Number(match[4]) : null;
      }
    }
  }
  flush();
  return sessions.filter((s) => s.port > 0);
}
