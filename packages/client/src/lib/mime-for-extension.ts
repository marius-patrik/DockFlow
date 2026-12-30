import { DIRECT_CONTAINERS } from './video-cast';

export function mimeForExtension(extension: string): string {
  const ext = extension.toLowerCase().replace(/^\./, '');
  return (
    DIRECT_CONTAINERS[ext] ??
    (
      {
        mp3: 'audio/mpeg',
        flac: 'audio/flac',
        m4a: 'audio/mp4',
        aac: 'audio/aac',
        ogg: 'audio/ogg',
        wav: 'audio/wav',
      } as Record<string, string>
    )[ext] ??
    'application/octet-stream'
  );
}
