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

export type {
  CollaborationState,
  CollabRole,
  CommentReply,
  EditLock,
  ImageComment,
  ImageInvite,
  InviteRole,
  InviteStatus,
  OfflineOp,
  PresenceEntry,
  RolePermissions,
  SharedLibrary,
  SharedLibraryKind,
  ShareLink,
  StockLicense,
  VersionEntry,
} from './image-collaboration/part-01';
/** Split into declaration parts under ./image-collaboration/ so no single file is a god-file. */
export {
  addComment,
  addShareLink,
  contentChecksum,
  effectiveRole,
  emptyCollaborationState,
  extractMentions,
  inviteExpired,
  isEmail,
  normalizeCollaborationState,
  normalizeEmail,
  presenceColor,
  redeemableLink,
  rolePermissions,
  setInviteStatus,
  upsertInvite,
} from './image-collaboration/part-01';
export type { StockAsset, SyncStatus } from './image-collaboration/part-02';
export {
  acquireLock,
  activePresence,
  addVersionEntry,
  commentSummary,
  documentFonts,
  flushOfflineQueue,
  fontSyncStatus,
  licenseStockAsset,
  lockStatus,
  queueOfflineOp,
  releaseLock,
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
