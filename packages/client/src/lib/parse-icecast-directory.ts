import type { RadioStation } from './video-network';
import { xmlText } from './video-network-xml-text';

/** Parse an Icecast YP directory (yp.xml) station list. */
export function parseIcecastDirectory(xml: string): RadioStation[] {
  const stations: RadioStation[] = [];
  const pattern = /<entry>([\s\S]*?)<\/entry>/g;
  for (const entry of xml.matchAll(pattern)) {
    const block = entry[1] as string;
    const url = xmlText(block, 'listen_url');
    const name = xmlText(block, 'server_name');
    if (!url || !name) continue;
    const bitrate = xmlText(block, 'bitrate');
    stations.push({
      name,
      url,
      genre: xmlText(block, 'genre'),
      bitrateKbps: bitrate ? Number(bitrate) || null : null,
      codec: xmlText(block, 'server_type'),
    });
  }
  return stations;
}
