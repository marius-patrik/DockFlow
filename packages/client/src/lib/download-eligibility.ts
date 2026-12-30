import { licenceDisplay } from './licence-display';

/**
 * Download is allowed only on the source's own say-so: an explicit
 * downloadable flag, or a CC/public-domain licence on a direct file.
 * "Licence not stated" is never downloadable.
 */
export function downloadEligibility(track: {
  licence: string;
  downloadable: boolean;
  streamUrl: string | null;
}): { allowed: boolean; reason: string } {
  if (!track.streamUrl) return { allowed: false, reason: 'No direct file to download' };
  if (track.downloadable) return { allowed: true, reason: 'Source marks this track downloadable' };
  const { badge } = licenceDisplay(track.licence);
  if (badge) return { allowed: true, reason: `Licensed ${badge}` };
  return { allowed: false, reason: 'Licence does not clearly permit download' };
}
