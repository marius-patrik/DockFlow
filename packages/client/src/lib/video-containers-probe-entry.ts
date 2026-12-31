import { containerById } from './container-by-id';
import { type ContainerEntry, VIDEO_CONTAINERS } from './video-containers';

export function probeEntry(probeFormat: string, extension: string): ContainerEntry | null {
  const tokens = probeFormat
    .toLowerCase()
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);
  if (tokens.length === 0) return null;
  // ffprobe reports MKV and WebM alike as "matroska,webm": the
  // extension is the only disambiguator, and only towards WebM.
  if (tokens.includes('matroska') && tokens.includes('webm'))
    return containerById(extension === 'webm' ? 'webm' : 'matroska');
  // The ISO BMFF family reports "mov,mp4,m4a,3gp,3g2,mj2": only a
  // .3gp/.3g2 name makes it the broadcast family.
  if (tokens.includes('mov') && tokens.includes('mp4'))
    return containerById(extension === '3gp' || extension === '3g2' ? 'broadcast' : 'iso-bmff');
  for (const token of tokens) {
    const match = VIDEO_CONTAINERS.find((container) => container.probeFormats.includes(token));
    if (match) return match;
  }
  return null;
}
