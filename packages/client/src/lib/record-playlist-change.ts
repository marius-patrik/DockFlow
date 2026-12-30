import { ACTIVITY_CAP, HISTORY_CAP, type PlaylistDetails } from './music-playlist-depth';

/** Append a version snapshot + activity entry (capped, newest last). */
export function recordPlaylistChange(
  details: PlaylistDetails,
  change: {
    at: string;
    action: string;
    actorId: string;
    name: string;
    trackIds: number[];
    detail?: string | undefined;
  },
): PlaylistDetails {
  return {
    ...details,
    history: [
      ...details.history,
      {
        at: change.at,
        action: change.action,
        actorId: change.actorId,
        name: change.name,
        trackIds: [...change.trackIds],
      },
    ].slice(-HISTORY_CAP),
    activity: [
      ...details.activity,
      {
        at: change.at,
        actorId: change.actorId,
        action: change.action,
        detail: change.detail ?? '',
      },
    ].slice(-ACTIVITY_CAP),
  };
}
