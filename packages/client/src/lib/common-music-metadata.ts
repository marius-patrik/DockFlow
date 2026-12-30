import {
  MUSIC_METADATA_FIELDS,
  type MusicMetadataField,
  type MusicMetadataPatch,
} from '@dockflow/plugin-music/functions/music-metadata';

/** Common values across a selection; differing fields are omitted. */
export function commonMusicMetadata(
  tracks: Array<Partial<Record<MusicMetadataField, string | number | boolean | null | undefined>>>,
): MusicMetadataPatch {
  const common: MusicMetadataPatch = {};
  for (const field of MUSIC_METADATA_FIELDS) {
    const first = tracks[0]?.[field] ?? null;
    if (tracks.every((track) => (track[field] ?? null) === first)) common[field] = first;
  }
  return common;
}
