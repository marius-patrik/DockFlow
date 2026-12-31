import type { MusicFocusTarget, MusicTargetKind } from '@dockflow/lib/music-shell';

/** Parse a ctxAttrs payload (track ids travel comma-joined). */
export function musicTargetFromPayload(
  kind: MusicTargetKind,
  payload: Record<string, string>,
): MusicFocusTarget | null {
  const trackIds = (payload['track-ids'] ?? '')
    .split(',')
    .map((part) => Number(part))
    .filter((id) => Number.isInteger(id) && id > 0);
  if (trackIds.length === 0) return null;
  return {
    kind,
    id: payload.id ?? payload.label ?? String(trackIds[0]),
    label: payload.label ?? '',
    trackIds,
  };
}
