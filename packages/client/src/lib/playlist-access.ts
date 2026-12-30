import type { PlaylistAccess, PlaylistDetails } from './music-playlist-depth';

export function playlistAccess(
  details: PlaylistDetails,
  ownerId: string,
  userId: string,
): PlaylistAccess {
  if (userId === ownerId) return 'owner';
  const collaborator = details.collaborators.find((entry) => entry.userId === userId);
  return collaborator ? collaborator.role : 'none';
}
