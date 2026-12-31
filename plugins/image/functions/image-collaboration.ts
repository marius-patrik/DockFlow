/**
 * Image collaboration, cloud & sharing (§24) — pure logic.
 *
 * The server owns documents per account; this module is the contract for
 * everything layered on top: roles/permissions, invites, share-for-review
 * links (only token hashes are ever stored), comment pins with replies and
 * @mentions, live presence + lock-based co-editing, cloud version history
 * entries, offline operation queue + sync state, shared libraries/presets,
 * document-font activation, the local stock catalogue (watermark preview,
 * license on use) and the web/mobile companion status. No I/O here; the
 * server (`packages/server/src/image-collaboration.ts`) persists and renders.
 */

export type {
  CollaborationState,
  MentionNotification,
} from './image-collaboration/part-01';
/** Split into declaration parts under ./image-collaboration/ so no single file is a god-file. */
export {
  addComment,
  addGuestComment,
  addShareLink,
  contentChecksum,
  effectiveRole,
  emptyCollaborationState,
  extractMentions,
  GUEST_COMMENT_LIMIT,
  guestAuthorId,
  guestCommentLink,
  inviteExpired,
  normalizeCollaborationState,
  normalizePresenceRect,
  redeemableLink,
  rolePermissions,
  setInviteStatus,
  upsertInvite,
} from './image-collaboration/part-01';
export type { StockAsset } from './image-collaboration/part-02';
export {
  acquireLock,
  activePresence,
  addVersionEntry,
  commentSummary,
  deliverMentionNotifications,
  documentFonts,
  flushOfflineQueue,
  followTarget,
  fontSyncStatus,
  licenseStockAsset,
  lockStatus,
  markMentionNotificationsRead,
  mentionInbox,
  mentionRecipients,
  queueOfflineOp,
  releaseLock,
  remotePresence,
  replyAsGuest,
  replyToComment,
  responsiveStatus,
  STOCK_ASSETS,
  searchStock,
  setCommentResolved,
  shareLibrary,
  stockWatermarkPlan,
  syncStatus,
  teamWorkspaceSummary,
  upsertPresence,
} from './image-collaboration/part-02';
