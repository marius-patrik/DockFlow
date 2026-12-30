import { orderedTimeline } from './ordered-timeline';
import type { Edition, EditionSummary, SegmentInfo } from './video-chapters';

export function editionCatalogue(
  editions: Edition[],
  segments: SegmentInfo[],
  ownDurationSec = 0,
): { editions: EditionSummary[]; selectedId: string | null } {
  const summaries = editions
    .filter((edition) => !edition.hidden)
    .map((edition) => {
      const timeline = orderedTimeline(edition, segments, ownDurationSec);
      return {
        id: edition.id,
        label: edition.label,
        ordered: edition.ordered,
        isDefault: Boolean(edition.isDefault),
        chapterCount: timeline.entries.length,
        virtualDurationSec: timeline.virtualDurationSec,
        missingSegmentUids: timeline.missingSegmentUids,
        playable: timeline.missingSegmentUids.length === 0 && timeline.entries.length > 0,
      };
    });
  const selected =
    summaries.find((edition) => edition.isDefault && edition.playable) ??
    summaries.find((edition) => edition.playable) ??
    summaries[0] ??
    null;
  return { editions: summaries, selectedId: selected?.id ?? null };
}
