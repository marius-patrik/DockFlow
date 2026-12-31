import type { RadioDirectoryStation, RadioStationInput } from './music-radio';
import { cleanText } from './music-radio-clean-text';
import { normalizeRadioStation } from './normalize-radio-station';

/** Map one Radio Browser API station object; null when unusable. */
export function parseRadioBrowserStation(raw: unknown): RadioDirectoryStation | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const normalized = normalizeRadioStation({
    name: cleanText(row.name, 200),
    streamUrl: cleanText(row.url_resolved, 2000) || cleanText(row.url, 2000),
    homepage: cleanText(row.homepage, 2000),
    favicon: cleanText(row.favicon, 2000),
    country: cleanText(row.country, 100),
    language: cleanText(row.language, 100),
    tags: cleanText(row.tags, 500),
    codec: cleanText(row.codec, 32),
    bitrate: Number(row.bitrate) || 0,
    source: 'radio-browser',
    externalId: cleanText(row.stationuuid, 64),
  });
  if (!normalized) return null;
  return {
    ...(normalized as Required<RadioStationInput>),
    source: 'radio-browser',
    votes: Math.max(0, Number(row.votes) || 0),
    clickCount: Math.max(0, Number(row.clickcount) || 0),
    lastCheckOk: row.lastcheckok === 1 || row.lastcheckok === true,
  };
}
