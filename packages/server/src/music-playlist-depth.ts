import { musicPlaylists, musicTracks } from '@dockflow/client/db/schema';
import { enhanceSuggestions } from '@dockflow/client/lib/enhance-suggestions';
import { expandAddSelection } from '@dockflow/client/lib/expand-add-selection';
import { movePositions } from '@dockflow/client/lib/move-positions';
import type { PlaylistDetails } from '@dockflow/client/lib/music-playlist-depth';
import { PLAYLIST_SORT_FIELDS } from '@dockflow/client/lib/music-playlist-tools';
import { normalizeCoverUrl } from '@dockflow/client/lib/normalize-cover-url';
import { normalizeFolderPath } from '@dockflow/client/lib/normalize-folder-path';
import { normalizePlaylistDetails } from '@dockflow/client/lib/normalize-playlist-details';
import { playlistAccess } from '@dockflow/client/lib/playlist-access';
import { playlistFolderTree } from '@dockflow/client/lib/playlist-folder-tree';
import { playlistPage } from '@dockflow/client/lib/playlist-page';
import { playlistRadioQueue } from '@dockflow/client/lib/playlist-radio-queue';
import { recordPlaylistChange } from '@dockflow/client/lib/record-playlist-change';
import { removePositions } from '@dockflow/client/lib/remove-positions';
import { sortPlaylistsForSidebar } from '@dockflow/client/lib/sort-playlists-for-sidebar';
import { sortWithUndo } from '@dockflow/client/lib/sort-with-undo';
import { trashState } from '@dockflow/client/lib/trash-state';
import { versionDiff } from '@dockflow/client/lib/version-diff';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicPlaylists, musicTracks } from './db/schema';
import { resolvedPlaylistTrackIds } from './music/resolved-playlist-track-ids';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Playlist depth procedures (slice 37,
 * .agents/notes/plans/music-playlist-depth.md): playlist page, folders,
 * description/cover/pin/visibility, add-selection, multi-select
 * remove/move, sort with undo, enhance, radio, trash/restore/purge,
 * version history, collaborators with editor access. All
 * auto-projected as MCP tools.
 */

type PlaylistRow = typeof musicPlaylists.$inferSelect;
type Db = ReturnType<typeof requireDb>;

const idInput = z.object({ id: z.number().int() });

function rowTrackIds(row: PlaylistRow): number[] {
  return Array.isArray(row.trackIds) ? (row.trackIds as number[]) : [];
}

async function loadPlaylist(db: Db, id: number): Promise<PlaylistRow> {
  const [row] = await db.select().from(musicPlaylists).where(eq(musicPlaylists.id, id)).limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
  return row;
}

function requireAccess(row: PlaylistRow, userId: string, write: boolean) {
  const details = normalizePlaylistDetails(row.details);
  const access = playlistAccess(details, row.userId, userId);
  if (access === 'none' || (write && access === 'viewer')) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
  }
  return { details, access };
}

async function ownerTracks(db: Db, ownerId: string) {
  return db.select().from(musicTracks).where(eq(musicTracks.userId, ownerId));
}

async function saveChange(
  db: Db,
  row: PlaylistRow,
  details: PlaylistDetails,
  trackIds: number[],
  action: string,
  actorId: string,
  detail = '',
) {
  const at = new Date().toISOString();
  const recorded = recordPlaylistChange(details, {
    at,
    action,
    actorId,
    name: row.name,
    trackIds,
    detail,
  });
  const [updated] = await db
    .update(musicPlaylists)
    .set({ details: recorded, trackIds, updatedAt: new Date() })
    .where(eq(musicPlaylists.id, row.id))
    .returning();
  return { ...updated, details: recorded };
}

export const musicPlaylistDepthProcedures = {
  playlistPage: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const db = requireDb();
    const row = await loadPlaylist(db, input.id);
    const { details, access } = requireAccess(row, ctx.session.user.id, false);
    const trackIds = await resolvedPlaylistTrackIds(row.userId, row);
    const library = await ownerTracks(db, row.userId);
    const byId = new Map(library.map((track) => [track.id, track]));
    const tracks = trackIds.map((id) => byId.get(id)).filter((track) => track !== undefined);
    return {
      id: row.id,
      name: row.name,
      kind: row.kind,
      access,
      ownerId: row.userId,
      trackIds,
      tracks,
      page: playlistPage(details, tracks),
      trash: trashState(details),
    };
  }),
  playlistFolders: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(musicPlaylists)
      .where(eq(musicPlaylists.userId, ctx.session.user.id));
    const visible = sortPlaylistsForSidebar(
      rows
        .map((row) => ({ ...row, details: normalizePlaylistDetails(row.details) }))
        .filter((row) => !row.details.deletedAt),
    );
    return {
      playlists: visible.map((row) => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        trackCount: rowTrackIds(row).length,
        details: row.details,
      })),
      tree: playlistFolderTree(visible),
    };
  }),
  updatePlaylistDetails: protectedProcedure
    .input(
      idInput.extend({
        description: z.string().max(2000).optional(),
        coverUrl: z.string().max(2_000_000).nullable().optional(),
        folder: z.string().max(500).optional(),
        pinned: z.boolean().optional(),
        visibility: z.enum(['private', 'public']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      const { details, access } = requireAccess(row, ctx.session.user.id, true);
      if (access !== 'owner') {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the owner edits details' });
      }
      const next: PlaylistDetails = {
        ...details,
        description: input.description ?? details.description,
        coverUrl:
          input.coverUrl === undefined ? details.coverUrl : normalizeCoverUrl(input.coverUrl),
        folder: input.folder === undefined ? details.folder : normalizeFolderPath(input.folder),
        pinned: input.pinned ?? details.pinned,
        visibility: input.visibility ?? details.visibility,
      };
      return saveChange(db, row, next, rowTrackIds(row), 'details', ctx.session.user.id);
    }),
  addToPlaylistSelection: protectedProcedure
    .input(
      idInput.extend({
        trackIds: z.array(z.number().int()).max(500).default([]),
        album: z.string().max(300).optional(),
        artist: z.string().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      const { details } = requireAccess(row, ctx.session.user.id, true);
      if (row.kind === 'smart') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Smart playlists use rules' });
      }
      const library = await ownerTracks(db, row.userId);
      const additions = expandAddSelection(library, input);
      const trackIds = [...rowTrackIds(row), ...additions].slice(0, 5000);
      const saved = await saveChange(
        db,
        row,
        details,
        trackIds,
        'tracks-added',
        ctx.session.user.id,
        `${additions.length} added`,
      );
      return { ...saved, added: additions.length };
    }),
  removePlaylistPositions: protectedProcedure
    .input(idInput.extend({ positions: z.array(z.number().int().min(0)).max(5000) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      const { details } = requireAccess(row, ctx.session.user.id, true);
      const trackIds = removePositions(rowTrackIds(row), input.positions);
      return saveChange(db, row, details, trackIds, 'tracks-removed', ctx.session.user.id);
    }),
  movePlaylistPositions: protectedProcedure
    .input(
      idInput.extend({
        positions: z.array(z.number().int().min(0)).max(5000),
        targetIndex: z.number().int().min(0).max(5000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      const { details } = requireAccess(row, ctx.session.user.id, true);
      const trackIds = movePositions(rowTrackIds(row), input.positions, input.targetIndex);
      return saveChange(db, row, details, trackIds, 'tracks-moved', ctx.session.user.id);
    }),
  sortPlaylist: protectedProcedure
    .input(
      idInput.extend({
        field: z.enum(PLAYLIST_SORT_FIELDS),
        direction: z.enum(['asc', 'desc']).default('asc'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      const { details } = requireAccess(row, ctx.session.user.id, true);
      const library = await ownerTracks(db, row.userId);
      const byId = new Map(library.map((track) => [track.id, track]));
      const tracks = rowTrackIds(row)
        .map((id) => byId.get(id))
        .filter((track) => track !== undefined);
      const { trackIds, undo } = sortWithUndo(tracks, input.field, input.direction);
      const saved = await saveChange(
        db,
        row,
        details,
        trackIds,
        'sorted',
        ctx.session.user.id,
        `${input.field} ${input.direction}`,
      );
      return { ...saved, undo };
    }),
  undoPlaylistSort: protectedProcedure
    .input(idInput.extend({ trackIds: z.array(z.number().int()).max(5000) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      const { details } = requireAccess(row, ctx.session.user.id, true);
      const library = await ownerTracks(db, row.userId);
      const owned = new Set(library.map((track) => track.id));
      const trackIds = input.trackIds.filter((id) => owned.has(id));
      return saveChange(db, row, details, trackIds, 'sort-undone', ctx.session.user.id);
    }),
  enhancePlaylist: protectedProcedure
    .input(idInput.extend({ limit: z.number().int().min(1).max(100).default(20) }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      requireAccess(row, ctx.session.user.id, false);
      const library = await ownerTracks(db, row.userId);
      const byId = new Map(library.map((track) => [track.id, track]));
      return enhanceSuggestions(library, rowTrackIds(row), input.limit).map((suggestion) => ({
        ...suggestion,
        track: byId.get(suggestion.trackId),
      }));
    }),
  playlistRadio: protectedProcedure
    .input(idInput.extend({ limit: z.number().int().min(1).max(500).default(100) }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      requireAccess(row, ctx.session.user.id, false);
      const library = await ownerTracks(db, row.userId);
      return { trackIds: playlistRadioQueue(library, rowTrackIds(row), input.limit) };
    }),
  trashPlaylist: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const row = await loadPlaylist(db, input.id);
    const { details, access } = requireAccess(row, ctx.session.user.id, true);
    if (access !== 'owner') throw new TRPCError({ code: 'FORBIDDEN', message: 'Owner only' });
    return saveChange(
      db,
      row,
      { ...details, deletedAt: new Date().toISOString() },
      rowTrackIds(row),
      'trashed',
      ctx.session.user.id,
    );
  }),
  restorePlaylist: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const row = await loadPlaylist(db, input.id);
    const { details, access } = requireAccess(row, ctx.session.user.id, true);
    if (access !== 'owner') throw new TRPCError({ code: 'FORBIDDEN', message: 'Owner only' });
    return saveChange(
      db,
      row,
      { ...details, deletedAt: null },
      rowTrackIds(row),
      'restored',
      ctx.session.user.id,
    );
  }),
  purgePlaylist: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const row = await loadPlaylist(db, input.id);
    const { details, access } = requireAccess(row, ctx.session.user.id, true);
    if (access !== 'owner') throw new TRPCError({ code: 'FORBIDDEN', message: 'Owner only' });
    if (!details.deletedAt) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Trash the playlist first' });
    }
    await db
      .delete(musicPlaylists)
      .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, ctx.session.user.id)));
    return { ok: true };
  }),
  trashedPlaylists: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(musicPlaylists)
      .where(eq(musicPlaylists.userId, ctx.session.user.id));
    return rows
      .map((row) => ({ ...row, details: normalizePlaylistDetails(row.details) }))
      .filter((row) => row.details.deletedAt)
      .map((row) => ({ ...row, trash: trashState(row.details) }));
  }),
  playlistHistory: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const db = requireDb();
    const row = await loadPlaylist(db, input.id);
    const { details } = requireAccess(row, ctx.session.user.id, false);
    return {
      history: details.history.map((version, index) => ({
        ...version,
        index,
        diff:
          index === 0
            ? null
            : versionDiff(details.history[index - 1]?.trackIds ?? [], version.trackIds),
      })),
      activity: details.activity,
    };
  }),
  restorePlaylistVersion: protectedProcedure
    .input(idInput.extend({ index: z.number().int().min(0) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      const { details } = requireAccess(row, ctx.session.user.id, true);
      const version = details.history[input.index];
      if (!version) throw new TRPCError({ code: 'NOT_FOUND', message: 'Version not found' });
      const library = await ownerTracks(db, row.userId);
      const owned = new Set(library.map((track) => track.id));
      const trackIds = version.trackIds.filter((id) => owned.has(id));
      return saveChange(
        db,
        row,
        details,
        trackIds,
        'version-restored',
        ctx.session.user.id,
        version.at,
      );
    }),
  setPlaylistCollaborators: protectedProcedure
    .input(
      idInput.extend({
        collaborators: z
          .array(
            z.object({
              userId: z.string().min(1).max(200),
              name: z.string().max(200).default(''),
              role: z.enum(['editor', 'viewer']).default('editor'),
            }),
          )
          .max(50),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const row = await loadPlaylist(db, input.id);
      const { details, access } = requireAccess(row, ctx.session.user.id, true);
      if (access !== 'owner') throw new TRPCError({ code: 'FORBIDDEN', message: 'Owner only' });
      const at = new Date().toISOString();
      const collaborators = input.collaborators
        .filter((entry) => entry.userId !== row.userId)
        .map((entry) => ({
          ...entry,
          name: entry.name || entry.userId,
          addedAt: details.collaborators.find((c) => c.userId === entry.userId)?.addedAt ?? at,
        }));
      return saveChange(
        db,
        row,
        { ...details, collaborators },
        rowTrackIds(row),
        'collaborators',
        ctx.session.user.id,
        `${collaborators.length} collaborators`,
      );
    }),
  collaborativePlaylists: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db.select().from(musicPlaylists);
    return rows
      .map((row) => ({ ...row, details: normalizePlaylistDetails(row.details) }))
      .filter(
        (row) =>
          row.userId !== ctx.session.user.id &&
          !row.details.deletedAt &&
          playlistAccess(row.details, row.userId, ctx.session.user.id) !== 'none',
      )
      .map((row) => ({
        id: row.id,
        name: row.name,
        ownerId: row.userId,
        access: playlistAccess(row.details, row.userId, ctx.session.user.id),
        trackCount: rowTrackIds(row).length,
        details: row.details,
      }));
  }),
};
