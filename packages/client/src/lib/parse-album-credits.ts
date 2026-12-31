import type { AlbumCredits } from './music-enrichment';

export function parseAlbumCredits(json: unknown): AlbumCredits | null {
  const release = json as Record<string, unknown> | null;
  if (!release || typeof release.id !== 'string' || typeof release.title !== 'string') {
    return null;
  }
  const credits = Array.isArray(release['artist-credit'])
    ? (release['artist-credit'] as { name?: string | undefined; joinphrase?: string }[])
    : [];
  const labelInfo = Array.isArray(release['label-info'])
    ? (release['label-info'] as {
        'catalog-number'?: string;
        label?: { name?: string | undefined } | undefined;
      }[])
    : [];
  const media = Array.isArray(release.media) ? (release.media as { 'track-count'?: number }[]) : [];
  return {
    mbid: release.id,
    title: release.title,
    artistCredit: credits
      .map((credit) => `${credit.name ?? ''}${credit.joinphrase ?? ''}`)
      .join(''),
    date: typeof release.date === 'string' ? release.date : '',
    country: typeof release.country === 'string' ? release.country : '',
    barcode: typeof release.barcode === 'string' ? release.barcode : '',
    asin: typeof release.asin === 'string' ? release.asin : '',
    packaging: typeof release.packaging === 'string' ? release.packaging : '',
    status: typeof release.status === 'string' ? release.status : '',
    labels: labelInfo
      .map((entry) => ({
        name: entry.label?.name ?? '',
        catalogNumber: entry['catalog-number'] ?? '',
      }))
      .filter((entry) => entry.name),
    trackCount: media.reduce((sum, medium) => sum + (medium['track-count'] ?? 0), 0),
  };
}
