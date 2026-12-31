import { licenceDisplay } from './licence-display';
import type { RemoteTrack } from './music-remote-sources';
import { remoteSource } from './remote-source';

export function finishTrack(
  partial: Omit<RemoteTrack, 'licenceBadge' | 'licenceUrl' | 'attribution'>,
): RemoteTrack {
  const display = licenceDisplay(partial.licence);
  const source = remoteSource(partial.source);
  return {
    ...partial,
    licenceBadge: display.badge,
    licenceUrl: display.url,
    attribution: partial.artist
      ? `${partial.artist} via ${source?.name ?? partial.source}`
      : (source?.attribution ?? ''),
  };
}
