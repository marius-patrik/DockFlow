import type { RadioStationInput } from './music-radio';
import { cleanText } from './music-radio-clean-text';
import { normalizeRadioUrl } from './normalize-radio-url';

/** Validate + clamp a station coming from the panel or an agent. */
export function normalizeRadioStation(input: RadioStationInput): RadioStationInput | null {
  const streamUrl = normalizeRadioUrl(input.streamUrl ?? '');
  const name = cleanText(input.name, 200);
  if (!streamUrl || !name) return null;
  const bitrate = Number(input.bitrate);
  return {
    name,
    streamUrl,
    homepage: normalizeRadioUrl(input.homepage ?? '') ?? '',
    favicon: normalizeRadioUrl(input.favicon ?? '') ?? '',
    country: cleanText(input.country, 100),
    language: cleanText(input.language, 100),
    tags: cleanText(input.tags, 500),
    codec: cleanText(input.codec, 32).toUpperCase(),
    bitrate: Number.isFinite(bitrate) && bitrate > 0 ? Math.min(Math.round(bitrate), 2000) : 0,
    source: input.source === 'radio-browser' ? 'radio-browser' : 'custom',
    externalId: cleanText(input.externalId, 64),
  };
}
