import type { CatalogueAlbum, CatalogueAlbumTrack } from './music-catalogue-depth';
import { artistCreditText } from './music-catalogue-depth-artist-credit-text';
import { asArray } from './music-catalogue-depth-as-array';
import { asNumber } from './music-catalogue-depth-as-number';
import { asRecord } from './music-catalogue-depth-as-record';
import { asString } from './music-catalogue-depth-as-string';

export function parseMusicBrainzRelease(raw: unknown): CatalogueAlbum | null {
  const release = asRecord(raw);
  const id = asString(release.id);
  const title = asString(release.title);
  if (!id || !title) return null;
  const labelInfo = asRecord(asArray(release['label-info'])[0]);
  const tracks: CatalogueAlbumTrack[] = [];
  asArray(release.media).forEach((mediumRaw, mediumIndex) => {
    const medium = asRecord(mediumRaw);
    for (const trackRaw of asArray(medium.tracks)) {
      const track = asRecord(trackRaw);
      const recording = asRecord(track.recording);
      tracks.push({
        medium: mediumIndex + 1,
        position: asNumber(track.position) ?? tracks.length + 1,
        title: asString(track.title) || asString(recording.title),
        artist: artistCreditText(track['artist-credit'] ?? recording['artist-credit']),
        lengthMs: asNumber(track.length) ?? asNumber(recording.length),
        recordingId: asString(recording.id),
      });
    }
  });
  const lengths = tracks.map((track) => track.lengthMs).filter((v): v is number => v !== null);
  return {
    id,
    title,
    artist: artistCreditText(release['artist-credit']),
    date: asString(release.date),
    country: asString(release.country),
    status: asString(release.status),
    packaging: asString(release.packaging),
    barcode: asString(release.barcode),
    label: asString(asRecord(labelInfo.label).name),
    catalogueNumber: asString(labelInfo['catalog-number']),
    artworkUrl: `https://coverartarchive.org/release/${id}/front-500`,
    tracks,
    totalLengthMs:
      lengths.length === tracks.length && tracks.length > 0
        ? lengths.reduce((sum, v) => sum + v, 0)
        : null,
  };
}
