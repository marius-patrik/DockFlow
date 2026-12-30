import { editionCatalogue } from './edition-catalogue';
import type { Edition, EditionSummary, SegmentInfo } from './video-chapters';

/** Preferred edition wins when playable; otherwise catalogue selection. */
export function selectEdition(
  editions: Edition[],
  segments: SegmentInfo[],
  preferredId?: string | null,
  ownDurationSec = 0,
): EditionSummary | null {
  const catalogue = editionCatalogue(editions, segments, ownDurationSec);
  const preferred = preferredId
    ? catalogue.editions.find((edition) => edition.id === preferredId && edition.playable)
    : undefined;
  return (
    preferred ?? catalogue.editions.find((edition) => edition.id === catalogue.selectedId) ?? null
  );
}
