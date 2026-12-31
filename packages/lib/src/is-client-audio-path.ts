import { CLIENT_AUDIO_EXTENSIONS } from '@dockflow/lib/music-residency-depth';

export function isClientAudioPath(relPath: string): boolean {
  const ext = relPath.toLowerCase().split('.').pop() ?? '';
  return CLIENT_AUDIO_EXTENSIONS.includes(ext);
}
