/**
 * Music slice 17: social & sharing (.agents/requirements/music-app.md).
 * Per-surface privacy profile (everything defaults private), share
 * links for tracks/albums/playlists with start-at timestamps, expiry
 * and revocation, share-card PNG generation, follows + activity feed,
 * likes/comments/reports on shares, blocks, and save-shared-to-library
 * (metadata copy only — audio bytes never move through a share).
 * Pure logic in `packages/client/src/lib/music-social.ts`; every procedure
 * auto-projects as an MCP tool.
 */

export { musicSocialProcedures } from './music-social/music-social-procedures';
