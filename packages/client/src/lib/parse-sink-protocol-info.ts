import { parseSoapValue } from './parse-soap-value';
import type { SinkProtocol } from './video-cast';

/** Parse ConnectionManager GetProtocolInfo `<Sink>` protocolInfo list. */
export function parseSinkProtocolInfo(xml: string): SinkProtocol[] {
  const sink = parseSoapValue(xml, 'Sink');
  if (!sink) return [];
  const out: SinkProtocol[] = [];
  for (const entry of sink.split(',')) {
    const parts = entry.trim().split(':');
    if (parts.length < 3 || !parts[2] || parts[2] === '*') continue;
    const profile =
      parts
        .slice(3)
        .join(':')
        .match(/DLNA\.ORG_PN=([^;]+)/)?.[1] ?? null;
    out.push({ mimeType: parts[2].toLowerCase(), dlnaProfile: profile });
  }
  return out;
}
