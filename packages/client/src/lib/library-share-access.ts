import type { ShareRole } from './music-library-sources';

// --- Sharing / isolation -----------------------------------------------------

export function libraryShareAccess(input: {
  ownerId: string;
  viewerId: string;
  role?: ShareRole | null | undefined;
}): {
  isOwner: boolean;
  canRead: boolean;
  canPlay: boolean;
  canEdit: boolean;
  canShare: boolean;
  reason: string;
} {
  const isOwner = !!input.ownerId && input.ownerId === input.viewerId;
  if (isOwner) {
    return {
      isOwner,
      canRead: true,
      canPlay: true,
      canEdit: true,
      canShare: true,
      reason: 'owner',
    };
  }
  if (!input.role) {
    return {
      isOwner,
      canRead: false,
      canPlay: false,
      canEdit: false,
      canShare: false,
      reason: 'per-account isolation: not shared with this account',
    };
  }
  return {
    isOwner,
    canRead: true,
    canPlay: input.role === 'player' || input.role === 'editor',
    canEdit: input.role === 'editor',
    canShare: false,
    reason: `shared as ${input.role}`,
  };
}
