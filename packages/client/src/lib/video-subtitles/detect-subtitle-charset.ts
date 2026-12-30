import type { SubtitleCharset } from './part-01';

/** Detect charset from BOM / UTF-8 validity / legacy-byte heuristics. */
export function detectSubtitleCharset(bytes: Uint8Array): SubtitleCharset {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  // UTF-16 without BOM: NULs concentrated on one side.
  let evenNul = 0;
  let oddNul = 0;
  const sample = Math.min(bytes.length, 4096);
  for (let i = 0; i < sample; i++) {
    if (bytes[i] === 0) i % 2 === 0 ? evenNul++ : oddNul++;
  }
  if (oddNul > sample / 8 && evenNul === 0) return 'utf-16le';
  if (evenNul > sample / 8 && oddNul === 0) return 'utf-16be';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return 'utf-8';
  } catch {
    // Central-European legacy SRTs (CS/SK/PL/HU) are the common case for
    // this app's locales; windows-1250 covers them. Callers can override.
    return 'windows-1250';
  }
}
