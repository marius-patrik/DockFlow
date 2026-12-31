import { type PlaylistDetails, TRASH_RETENTION_DAYS } from './music-playlist-depth';

export function trashState(
  details: PlaylistDetails,
  now = new Date(),
): { trashed: boolean; daysLeft: number; purgeable: boolean } {
  if (!details.deletedAt)
    return { trashed: false, daysLeft: TRASH_RETENTION_DAYS, purgeable: false };
  const elapsedDays = (now.getTime() - Date.parse(details.deletedAt)) / 86_400_000;
  const daysLeft = Math.max(0, Math.ceil(TRASH_RETENTION_DAYS - elapsedDays));
  return { trashed: true, daysLeft, purgeable: elapsedDays >= TRASH_RETENTION_DAYS };
}
