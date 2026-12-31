import { TRANSCODE_PROFILES, type TranscodeProfile } from '@dockflow/lib/music/music-formats';

export function transcodeProfile(id: string): TranscodeProfile | null {
  return TRANSCODE_PROFILES.find((entry) => entry.id === id) ?? null;
}
