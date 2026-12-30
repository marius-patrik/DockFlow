import type { MbArtist, MbArtistJson } from './music-enrichment';
import { yearOf } from './music-enrichment-year-of';

export function parseMusicBrainzArtist(json: unknown): MbArtist | null {
  const artist = json as MbArtistJson | null;
  if (!artist?.id || !artist.name) return null;
  let wikidataId: string | null = null;
  let wikipediaUrl: string | null = null;
  let officialUrl: string | null = null;
  const related: MbArtist['related'] = [];
  for (const relation of artist.relations ?? []) {
    const resource = relation.url?.resource ?? '';
    if (relation.type === 'wikidata' && resource) {
      wikidataId = /Q\d+/.exec(resource)?.[0] ?? null;
    } else if (relation.type === 'wikipedia' && resource) {
      wikipediaUrl = resource;
    } else if (relation.type === 'official homepage' && resource) {
      officialUrl = resource;
    }
    if (relation.artist?.id && relation.artist.name) {
      related.push({
        name: relation.artist.name,
        mbid: relation.artist.id,
        relation: relation.type ?? 'related',
      });
    }
  }
  const byCount = (entries: { name?: string | undefined; count?: number }[] | undefined) =>
    [...(entries ?? [])]
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
      .map((entry) => entry.name ?? '')
      .filter(Boolean)
      .slice(0, 8);
  return {
    mbid: artist.id,
    name: artist.name,
    sortName: artist['sort-name'] ?? artist.name,
    type: artist.type ?? '',
    country: artist.country ?? '',
    disambiguation: artist.disambiguation ?? '',
    beginYear: yearOf(artist['life-span']?.begin),
    endYear: yearOf(artist['life-span']?.end),
    ended: Boolean(artist['life-span']?.ended),
    genres: byCount(artist.genres),
    tags: byCount(artist.tags),
    aliases: (artist.aliases ?? [])
      .map((alias) => alias.name ?? '')
      .filter(Boolean)
      .slice(0, 12),
    wikidataId,
    wikipediaUrl,
    officialUrl,
    related: related.slice(0, 24),
    score: artist.score ?? 0,
  };
}
