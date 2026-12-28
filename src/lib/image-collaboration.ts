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
 * server (`src/server/image-collaboration.ts`) persists and renders.
 */

/** Split into declaration parts under ./image-collaboration/ so no single file is a god-file. */
export {
  rolePermissions,
  normalizeEmail,
  isEmail,
  extractMentions,
  presenceColor,
  contentChecksum,
  emptyCollaborationState,
  normalizeCollaborationState,
  inviteExpired,
  effectiveRole,
  upsertInvite,
  setInviteStatus,
  addShareLink,
  redeemableLink,
  addComment,
} from './image-collaboration/part-01';
export type {
  CollabRole,
  InviteRole,
  InviteStatus,
  ImageInvite,
  ShareLink,
  CommentReply,
  ImageComment,
  PresenceEntry,
  EditLock,
  VersionEntry,
  OfflineOp,
  SharedLibraryKind,
  SharedLibrary,
  StockLicense,
  CollaborationState,
  RolePermissions,
} from './image-collaboration/part-01';
export {
  replyToComment,
  setCommentResolved,
  commentSummary,
  upsertPresence,
  activePresence,
  acquireLock,
  releaseLock,
  lockStatus,
  addVersionEntry,
  syncStatus,
  queueOfflineOp,
  flushOfflineQueue,
  shareLibrary,
  teamWorkspaceSummary,
  documentFonts,
  fontSyncStatus,
  STOCK_ASSETS,
  searchStock,
  stockWatermarkPlan,
  licenseStockAsset,
  responsiveStatus,
} from './image-collaboration/part-02';
export type { SyncStatus, StockAsset } from './image-collaboration/part-02';
