import type { McpToolClass } from './types';

const DESTRUCTIVE =
  /(delete|remove|drop|truncate|purge|clear|revoke|disconnect|destroy|wipe|reset|forget|unlink|kill|terminate|mergepull|closeissue|closepull)/i;
const SECRET_PREFIXES = ['keychain.', 'githubAuth.'];
/** Destructive-by-effect procedures whose names miss the pattern above:
 *  tag write-back, wholesale playlist replacement/merge, and webhook
 *  management (server calls a user-chosen URL). */
const GATED_PATHS = new Set([
  'mcp.createToken',
  'workspaces.createInvite',
  'workspaces.acceptInvite',
  // Invite token is the credential: preview/claim stay confirmation-gated.
  'workspaces.invitePreview',
  'workspaces.claimInviteForSignup',
  // Ownership transfer + capability grants change who controls the
  // install/workspace/host paths: two-step confirmation (rows 43/45).
  'admin.transferOwnership',
  'workspaces.transferOwnership',
  // Erasure + full-workspace export: irreversible / whole-tenant
  // disclosure, two-step confirmation plus the in-procedure re-type.
  'admin.eraseMyAccount',
  'admin.eraseMyAccountAsync',
  'workspaces.erase',
  'workspaces.eraseAsync',
  'workspaces.exportData',
  'workspaces.exportDataAsync',
  'workspaces.exportArtefacts',
  'workspaces.exportArtefactDownload',
  'admin.grantCapability',
  'admin.setRole',
  'admin.setHostAccess',
  'music.updateTrackMetadata',
  'music.setPlaylistTracks',
  'music.mergePlaylists',
  'music.dedupePlaylist',
  'music.createAutomationHook',
  'music.deleteAutomationHook',
  'music.testAutomationHook',
  'music.deleteMyMusicData',
  'music.writeTrackTags',
  'music.setTrackArtwork',
  'music.applyAutoTag',
  'music.renameGenre',
  'music.undoMetadataEdit',
  'music.refreshTrackFileMetadata',
  'music.resolveDuplicates',
  'music.relinkTrack',
  'music.restoreLibrary',
  // Trash restore can overwrite the current file (discard undo).
  'files.trashRestore',
]);

/**
 * Gate class for a procedure: queries read, mutations write, and
 * destructive or secret-touching procedures require the two-step
 * confirmation (.agents/requirements/mcp-app-api.md).
 */
export function classifyTool(path: string, type: 'query' | 'mutation'): McpToolClass {
  if (SECRET_PREFIXES.some((prefix) => path.startsWith(prefix))) return 'gated';
  if (GATED_PATHS.has(path)) return 'gated';
  if (type === 'query') return 'read';
  if (DESTRUCTIVE.test(path)) return 'gated';
  if (path.startsWith('clipboard.')) return 'gated';
  return 'write';
}
