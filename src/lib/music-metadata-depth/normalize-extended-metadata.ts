import { normalizeGenre } from './normalize-genre';
import {
  EMPTY_EXTENDED_METADATA,
  EXTENDED_METADATA_NUMBER_FIELDS,
  EXTENDED_METADATA_TEXT_FIELDS,
  type ExtendedMusicMetadata,
} from './types';

function cleanText(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function cleanList(value: unknown, maxItems: number, maxLength = 300): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    const text = cleanText(entry, maxLength);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function boundedNumber(value: unknown, min: number, max: number): number | null {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.max(min, Math.min(max, Math.round(number * 1000) / 1000));
}

/** Junk-repair an extended metadata record from DB/client/agent input. */
export function normalizeExtendedMetadata(value: unknown): ExtendedMusicMetadata {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const out: ExtendedMusicMetadata = {
    ...EMPTY_EXTENDED_METADATA,
    artists: cleanList(raw.artists, 32),
    compilation: raw.compilation === true || raw.compilation === 1 || raw.compilation === '1',
    lyrics: cleanText(raw.lyrics, 100_000),
    lyricsSynced: false,
    tagPlayCount: (() => {
      const number = boundedNumber(raw.tagPlayCount, 0, 1_000_000_000);
      return number === null ? null : Math.round(number);
    })(),
    artworkSource: cleanText(raw.artworkSource, 64),
    artworkObject: cleanText(raw.artworkObject, 256),
    artistImageObject: cleanText(raw.artistImageObject, 256),
    bookletObjects: cleanList(raw.bookletObjects, 32, 256),
    genrePath: cleanList(raw.genrePath, 6, 120),
  };
  for (const field of EXTENDED_METADATA_TEXT_FIELDS) {
    out[field] = cleanText(raw[field], field.startsWith('musicBrainz') ? 64 : 500);
  }
  for (const field of EXTENDED_METADATA_NUMBER_FIELDS) {
    const isPeak = field.endsWith('Peak');
    out[field] = boundedNumber(raw[field], isPeak ? 0 : -60, isPeak ? 10 : 60);
  }
  out.lyricsSynced =
    raw.lyricsSynced === true || /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/.test(out.lyrics);
  if (!out.genrePath.length && typeof raw.genre === 'string') {
    out.genrePath = normalizeGenre(raw.genre).path;
  }
  return out;
}

/** Merge a patch over a stored record, preserving explicit clears. */
export function mergeExtendedMetadata(
  current: unknown,
  patch: Record<string, unknown>,
): ExtendedMusicMetadata {
  const merged: Record<string, unknown> = { ...normalizeExtendedMetadata(current), ...patch };
  // A patched raw genre re-derives the path unless the patch sets it too.
  if (typeof patch.genre === 'string' && !('genrePath' in patch)) delete merged.genrePath;
  return normalizeExtendedMetadata(merged);
}
