import { decodeXml } from './music-playlist-io-decode-xml';

/** Minimal plist value reader for the flat dicts iTunes XML uses. */
export function plistDictValues(block: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const match of block.matchAll(
    /<key>([^<]+)<\/key>\s*<(string|integer|real|date)>([^<]*)<\/\2>/g,
  )) {
    values.set(decodeXml(match[1] ?? ''), decodeXml(match[3] ?? ''));
  }
  return values;
}
