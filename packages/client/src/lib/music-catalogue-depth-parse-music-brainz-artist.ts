import type { CatalogueArtist } from './music-catalogue-depth';
import { asArray } from './music-catalogue-depth-as-array';
import { asNumber } from './music-catalogue-depth-as-number';
import { asRecord } from './music-catalogue-depth-as-record';
import { asString } from './music-catalogue-depth-as-string';

export function parseMusicBrainzArtist(raw: unknown): CatalogueArtist | null {
  const artist = asRecord(raw);
  const id = asString(artist.id);
  const name = asString(artist.name);
  if (!id || !name) return null;
  const lifeSpan = asRecord(artist['life-span']);
  return {
    id,
    name,
    sortName: asString(artist['sort-name']) || name,
    type: asString(artist.type),
    country: asString(artist.country),
    area: asString(asRecord(artist.area).name),
    beginYear: asString(lifeSpan.begin),
    endYear: asString(lifeSpan.end),
    ended: lifeSpan.ended === true,
    disambiguation: asString(artist.disambiguation),
    aliases: [
      ...new Set(
        asArray(artist.aliases)
          .map((alias) => asString(asRecord(alias).name))
          .filter((alias) => alias && alias !== name),
      ),
    ],
    tags: asArray(artist.tags)
      .map((tag) => asString(asRecord(tag).name))
      .filter(Boolean),
    score: asNumber(artist.score),
  };
}
