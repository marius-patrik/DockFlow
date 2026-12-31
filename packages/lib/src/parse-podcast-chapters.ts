import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { PodcastChapter } from '@dockflow/lib/music-podcast-depth';
import { finiteNumber } from '@dockflow/lib/music-podcast-depth-finite-number';
import { isRecord } from '@dockflow/lib/music-podcast-depth-is-record';

function cleanUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch (error) {
    ignoreCaughtError(
      'clean podcast url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return '';
  }
}

/** Podcasting 2.0 chapters JSON (object or JSON text), junk-tolerant. */
export function parsePodcastChapters(input: unknown): PodcastChapter[] {
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch (error) {
      ignoreCaughtError(
        'parse podcast chapters',
        error,
        'unparseable JSON is the invalid-input outcome',
      );
      return [];
    }
  }
  const rawList = isRecord(data) && Array.isArray(data.chapters) ? data.chapters : [];
  const chapters: PodcastChapter[] = [];
  for (const raw of rawList.slice(0, 1000)) {
    if (!isRecord(raw)) continue;
    const startSec = finiteNumber(raw.startTime);
    if (startSec === null || startSec < 0) continue;
    const endSec = finiteNumber(raw.endTime);
    chapters.push({
      startSec,
      endSec: endSec !== null && endSec > startSec ? endSec : null,
      title: typeof raw.title === 'string' ? raw.title.trim().slice(0, 300) : '',
      imageUrl: cleanUrl(raw.img),
      linkUrl: cleanUrl(raw.url),
      toc: raw.toc !== false,
    });
  }
  chapters.sort((a, b) => a.startSec - b.startSec);
  for (let i = 0; i < chapters.length; i += 1) {
    const chapter = chapters[i];
    const next = chapters[i + 1];
    if (chapter && chapter.endSec === null && next) chapter.endSec = next.startSec;
  }
  return chapters;
}
