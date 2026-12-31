import type { SsdpResponse } from './video-cast';

/** One entry per physical device: USN identity wins, then location. */
export function dedupeSsdpResponses(responses: SsdpResponse[]): SsdpResponse[] {
  const seen = new Set<string>();
  const out: SsdpResponse[] = [];
  for (const response of responses) {
    if (!response.location) continue;
    const uuid = response.usn?.match(/uuid:([0-9a-f-]{8,})/i)?.[1]?.toLowerCase();
    const key = uuid ? `uuid:${uuid}` : `loc:${response.location}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(response);
  }
  return out;
}
