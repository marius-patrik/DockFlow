import { formatChapterTime } from './format-chapter-time';
import type { Chapter, NormalizedChapters, RawChapter } from './video-chapters';
import { round3 } from './video-chapters-round3';

/**
 * Normalise raw probe chapters: drop invalid starts, clamp to duration,
 * sort, dedupe identical starts (a titled entry wins), fill missing ends
 * from the next chapter/duration, trim overlaps. Every repair is named
 * in `issues`; nothing is silently invented beyond `Chapter N` labels.
 */
export function normalizeChapters(raw: RawChapter[], durationSec = 0): NormalizedChapters {
  const issues: string[] = [];
  const duration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  const usable: RawChapter[] = [];
  for (const entry of raw ?? []) {
    if (!entry || !Number.isFinite(entry.startSec) || entry.startSec < 0) {
      issues.push('dropped chapter with invalid start');
      continue;
    }
    if (duration > 0 && entry.startSec >= duration) {
      issues.push(`dropped chapter at ${formatChapterTime(entry.startSec)} beyond duration`);
      continue;
    }
    usable.push(entry);
  }
  usable.sort((a, b) => a.startSec - b.startSec);
  const deduped: RawChapter[] = [];
  for (const entry of usable) {
    const prior = deduped[deduped.length - 1];
    if (prior && Math.abs(prior.startSec - entry.startSec) < 0.001) {
      issues.push(`duplicate chapter start ${formatChapterTime(entry.startSec)} merged`);
      if (!prior.title && entry.title) deduped[deduped.length - 1] = entry;
      continue;
    }
    deduped.push(entry);
  }
  const chapters: Chapter[] = deduped.map((entry, index) => {
    const nextStart = deduped[index + 1]?.startSec;
    let end = entry.endSec != null && Number.isFinite(entry.endSec) ? entry.endSec : null;
    if (end != null && nextStart != null && end > nextStart) {
      issues.push(`chapter ${index + 1} overlap trimmed to next chapter`);
      end = nextStart;
    }
    if (end == null || end <= entry.startSec) end = nextStart ?? (duration || entry.startSec);
    if (duration > 0) end = Math.min(end, duration);
    const title = entry.title?.trim() ?? '';
    if (!title) issues.push(`chapter ${index + 1} untitled, labelled Chapter ${index + 1}`);
    if (index > 0) {
      const gap = entry.startSec - (deduped[index - 1]?.endSec ?? entry.startSec);
      if (deduped[index - 1]?.endSec != null && gap > 1)
        issues.push(`gap of ${round3(gap)}s before chapter ${index + 1}`);
    }
    return {
      index,
      startSec: round3(entry.startSec),
      endSec: round3(end),
      durationSec: round3(Math.max(0, end - entry.startSec)),
      title: title || `Chapter ${index + 1}`,
      titled: title.length > 0,
      language: entry.language ?? null,
      uid: entry.uid ?? null,
      percent: duration > 0 ? round3((entry.startSec / duration) * 100) : 0,
      startLabel: formatChapterTime(entry.startSec),
      endLabel: formatChapterTime(end),
    };
  });
  return { chapters, durationSec: duration, issues };
}
