import type { ShareAccess, ShareVisibility } from './music-social';

/**
 * Decide whether a viewer may open a share. The owner always can (even
 * revoked/expired, so they can inspect what they shared); a block in
 * either direction hides it; public shares are listable, link shares
 * need the token (possession is the permission, checked by caller
 * resolving by token — `viaToken`).
 */
export function shareAccess(input: {
  ownerId: string;
  viewerId: string;
  visibility: ShareVisibility;
  revoked: boolean;
  expiresAtMs: number | null;
  nowMs: number;
  blockedEitherWay: boolean;
  viaToken: boolean;
}): ShareAccess {
  if (input.ownerId === input.viewerId) return 'ok';
  if (input.blockedEitherWay) return 'blocked';
  if (input.revoked) return 'revoked';
  if (input.expiresAtMs !== null && input.expiresAtMs <= input.nowMs) return 'expired';
  if (input.visibility === 'link' && !input.viaToken) return 'private';
  return 'ok';
}
