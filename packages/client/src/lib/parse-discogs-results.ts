import type { DiscogsCatalogueHit } from './music-catalogue-depth';
import { asArray } from './music-catalogue-depth-as-array';
import { asNumber } from './music-catalogue-depth-as-number';
import { asRecord } from './music-catalogue-depth-as-record';
import { asString } from './music-catalogue-depth-as-string';

/** Discogs database search results: `title` is "Artist - Release". */
export function parseDiscogsResults(payload: unknown): DiscogsCatalogueHit[] {
  const hits: DiscogsCatalogueHit[] = [];
  for (const raw of asArray(asRecord(payload).results)) {
    const item = asRecord(raw);
    const type = asString(item.type);
    if (type && type !== 'release' && type !== 'master') continue;
    const fullTitle = asString(item.title).trim();
    if (!fullTitle) continue;
    const splitAt = fullTitle.indexOf(' - ');
    const artist = splitAt > 0 ? fullTitle.slice(0, splitAt).trim() : '';
    const album = splitAt > 0 ? fullTitle.slice(splitAt + 3).trim() : fullTitle;
    const community = asRecord(item.community);
    const uri = asString(item.uri);
    hits.push({
      title: album,
      artist,
      album,
      year: asNumber(item.year) ?? (Number.parseInt(asString(item.year), 10) || null),
      label: asArray(item.label).map(asString).filter(Boolean).join(', '),
      catalogueNumber: asString(item.catno),
      format: asArray(item.format).map(asString).filter(Boolean).join(', '),
      artworkUrl: asString(item.cover_image) || asString(item.thumb) || null,
      have: asNumber(community.have),
      want: asNumber(community.want),
      externalRef: {
        provider: 'discogs',
        id: String(item.id ?? ''),
        url: uri ? `https://www.discogs.com${uri.startsWith('/') ? '' : '/'}${uri}` : '',
      },
    });
  }
  return hits;
}
