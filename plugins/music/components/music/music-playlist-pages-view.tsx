import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { filterPlaylistTracks } from '@dockflow/lib/filter-playlist-tracks';
import type { PlaylistFolderNode } from '@dockflow/plugin-music/functions/music-playlist-depth';
import { PLAYLIST_SORT_FIELDS } from '@dockflow/plugin-music/functions/music-playlist-tools';
import { requestMusicPlayback } from '@dockflow/plugin-music/functions/request-music-playback';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Disc3, Folder, Pin, Play, Radio, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from '../music-host/get-music-host';
import { formatMusicDuration } from './format-music-duration';

function FolderRows({
  nodes,
  depth,
  names,
  onOpen,
}: {
  nodes: PlaylistFolderNode[];
  depth: number;
  names: Map<number, string>;
  onOpen: (id: number) => void;
}) {
  return (
    <>
      {nodes.map((node) => (
        <div key={node.path}>
          <div
            className="flex items-center gap-2 py-0.5 text-sm font-medium"
            style={{ paddingInlineStart: depth * 16 }}
          >
            <Folder className="size-4 shrink-0 text-muted-foreground" />
            {node.name}
          </div>
          {node.playlistIds.map((id) => (
            <Button
              variant="plain"
              size="none"
              key={id}
              type="button"
              className="block py-0.5 text-start text-sm hover:underline"
              style={{ paddingInlineStart: (depth + 1) * 16 }}
              onClick={() => onOpen(id)}
            >
              {names.get(id) ?? id}
            </Button>
          ))}
          <FolderRows nodes={node.children} depth={depth + 1} names={names} onOpen={onOpen} />
        </div>
      ))}
    </>
  );
}

/**
 * Playlist depth (slice 37): folder tree with pinned first, playlist
 * page (collage/custom cover, description, stats, collaborators,
 * visibility), in-playlist filter, multi-select remove/move, sort
 * with undo, enhance accept/reject, playlist radio, trash and
 * version history.
 */
export function MusicPlaylistPagesView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const client = { music: getMusicHost().useMusicClient() };
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<number | null>(null);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [rejected, setRejected] = useState<Set<number>>(new Set());
  const [undoIds, setUndoIds] = useState<number[] | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [addArtist, setAddArtist] = useState('');
  const [addAlbum, setAddAlbum] = useState('');

  const folders = useQuery(trpc.music.playlistFolders.queryOptions());
  const page = useQuery({
    ...trpc.music.playlistPage.queryOptions({ id: openId ?? 0 }),
    enabled: openId != null,
  });
  const enhance = useQuery({
    ...trpc.music.enhancePlaylist.queryOptions({ id: openId ?? 0, limit: 20 }),
    enabled: openId != null,
  });
  const history = useQuery({
    ...trpc.music.playlistHistory.queryOptions({ id: openId ?? 0 }),
    enabled: openId != null,
  });
  const trashed = useQuery(trpc.music.trashedPlaylists.queryOptions());
  const collaborative = useQuery(trpc.music.collaborativePlaylists.queryOptions());
  const directory = useQuery({
    queryKey: trpc.music.socialDirectory.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.socialDirectory.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
      ),
  });

  const invalidate = () => {
    fireAndForget(
      'invalidate music playlist folders queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.playlistFolders.queryKey() }),
    );
    fireAndForget(
      'invalidate music playlists queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.playlists.queryKey() }),
    );
    fireAndForget(
      'invalidate music trashed playlists queries',
      queryClient.invalidateQueries({ queryKey: trpc.music.trashedPlaylists.queryKey() }),
    );
    if (openId != null) {
      fireAndForget(
        'invalidate music playlist page queries',
        queryClient.invalidateQueries({
          queryKey: trpc.music.playlistPage.queryKey({ id: openId }),
        }),
      );
      fireAndForget(
        'invalidate music enhance playlist queries',
        queryClient.invalidateQueries({
          queryKey: trpc.music.enhancePlaylist.queryKey({ id: openId, limit: 20 }),
        }),
      );
      fireAndForget(
        'invalidate music playlist history queries',
        queryClient.invalidateQueries({
          queryKey: trpc.music.playlistHistory.queryKey({ id: openId }),
        }),
      );
    }
  };
  const updateDetails = useMutation(
    trpc.music.updatePlaylistDetails.mutationOptions({ onSuccess: invalidate }),
  );
  const addSelection = useMutation(
    trpc.music.addToPlaylistSelection.mutationOptions({ onSuccess: invalidate }),
  );
  const removePositions = useMutation(
    trpc.music.removePlaylistPositions.mutationOptions({ onSuccess: invalidate }),
  );
  const movePositions = useMutation(
    trpc.music.movePlaylistPositions.mutationOptions({ onSuccess: invalidate }),
  );
  const sortPlaylist = useMutation(
    trpc.music.sortPlaylist.mutationOptions({
      onSuccess: (data) => {
        setUndoIds(data.undo.trackIds);
        invalidate();
      },
    }),
  );
  const undoSort = useMutation(
    trpc.music.undoPlaylistSort.mutationOptions({
      onSuccess: () => {
        setUndoIds(null);
        invalidate();
      },
    }),
  );
  const trash = useMutation(trpc.music.trashPlaylist.mutationOptions({ onSuccess: invalidate }));
  const restore = useMutation(
    trpc.music.restorePlaylist.mutationOptions({ onSuccess: invalidate }),
  );
  const purge = useMutation(trpc.music.purgePlaylist.mutationOptions({ onSuccess: invalidate }));
  const restoreVersion = useMutation(
    trpc.music.restorePlaylistVersion.mutationOptions({ onSuccess: invalidate }),
  );
  const setCollaborators = useMutation(
    trpc.music.setPlaylistCollaborators.mutationOptions({ onSuccess: invalidate }),
  );
  const radio = useMutation({
    mutationFn: async (id: number) =>
      queryClient.fetchQuery(trpc.music.playlistRadio.queryOptions({ id, limit: 100 })),
    onSuccess: (data) =>
      requestMusicPlayback({ trackIds: data.trackIds, label: page.data?.name ?? 'Radio' }),
  });

  const names = useMemo(
    () => new Map((folders.data?.playlists ?? []).map((p) => [p.id, p.name])),
    [folders.data],
  );
  const visibleTracks = useMemo(
    () => filterPlaylistTracks(page.data?.tracks ?? [], filter),
    [page.data, filter],
  );
  const open = (id: number) => {
    setOpenId(id);
    setSelected(new Set());
    setRejected(new Set());
    setUndoIds(null);
    setDescription(null);
    setFolder(null);
    setCoverUrl(null);
  };
  const details = page.data?.page;

  return (
    <section className="mb-4 rounded-lg border p-3">
      <p className="text-sm font-medium">{t('music.playlistPages')}</p>
      <p className="mb-3 text-xs text-muted-foreground">{t('music.playlistPagesHint')}</p>
      <div className="mb-3">
        {(folders.data?.tree.rootIds ?? []).map((id) => (
          <Button
            variant="plain"
            size="none"
            key={id}
            type="button"
            className="flex items-center gap-1 py-0.5 text-start text-sm hover:underline"
            onClick={() => open(id)}
          >
            {folders.data?.playlists.find((p) => p.id === id)?.details.pinned && (
              <Pin className="size-3.5" />
            )}
            {names.get(id) ?? id}
          </Button>
        ))}
        <FolderRows
          nodes={folders.data?.tree.folders ?? []}
          depth={0}
          names={names}
          onOpen={open}
        />
        {folders.data?.playlists.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('music.noPlaylists')}</p>
        )}
      </div>
      {(collaborative.data ?? []).length > 0 && (
        <div className="mb-3">
          <p className="text-xs font-medium">{t('music.playlistCollaborative')}</p>
          {collaborative.data?.map((playlist) => (
            <Button
              variant="plain"
              size="none"
              key={playlist.id}
              type="button"
              className="block py-0.5 text-start text-sm hover:underline"
              onClick={() => open(playlist.id)}
            >
              {playlist.name} · {playlist.access}
            </Button>
          ))}
        </div>
      )}

      {page.data && details && openId != null && (
        <div className="border-t pt-3">
          <div className="mb-2 flex items-start gap-3">
            <div className="grid size-20 shrink-0 grid-cols-2 overflow-hidden rounded-md bg-muted">
              {details.collageUrls.length > 0 ? (
                details.collageUrls.map((url) => (
                  <img key={url} src={url} alt="" className="size-full object-cover" />
                ))
              ) : (
                <Disc3 className="m-auto size-8 text-muted-foreground" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-base font-semibold">{page.data.name}</p>
              <p className="text-xs text-muted-foreground">
                {details.stats.count} · {formatMusicDuration(details.stats.totalDurationMs)} ·{' '}
                {details.stats.artistCount} {t('music.artists')} · {details.stats.albumCount}{' '}
                {t('music.albums')} · {details.stats.losslessCount} lossless
                {details.stats.genres.length > 0 && ` · ${details.stats.genres.join(', ')}`}
                {details.stats.decades.length > 0 &&
                  ` · ${details.stats.decades.map((d) => `${d}s`).join(', ')}`}
              </p>
              <p className="text-xs text-muted-foreground">
                {t(`music.playlistVisibility_${details.visibility}`)}
                {details.folder && ` · ${details.folder}`}
                {details.collaborators.length > 0 &&
                  ` · ${details.collaborators.map((c) => c.name).join(', ')}`}
              </p>
              <div className="mt-1 flex flex-wrap gap-2">
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="flex items-center gap-1 text-xs underline"
                  onClick={() =>
                    requestMusicPlayback({ trackIds: page.data.trackIds, label: page.data.name })
                  }
                >
                  <Play className="size-3" /> {t('music.playAll')}
                </Button>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="flex items-center gap-1 text-xs underline"
                  onClick={() => radio.mutate(openId)}
                >
                  <Radio className="size-3" /> {t('music.playlistRadio')}
                </Button>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="text-xs underline"
                  onClick={() => updateDetails.mutate({ id: openId, pinned: !details.pinned })}
                >
                  {details.pinned ? t('music.playlistUnpin') : t('music.playlistPin')}
                </Button>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="text-xs underline"
                  onClick={() =>
                    updateDetails.mutate({
                      id: openId,
                      visibility: details.visibility === 'public' ? 'private' : 'public',
                    })
                  }
                >
                  {t('music.playlistToggleVisibility')}
                </Button>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="flex items-center gap-1 text-xs underline"
                  onClick={() => trash.mutate({ id: openId })}
                >
                  <Trash2 className="size-3" /> {t('music.playlistTrash')}
                </Button>
              </div>
            </div>
          </div>

          <div className="mb-2 flex flex-wrap items-end gap-2">
            <label className="text-xs">
              {t('music.playlistDescription')}
              <Input
                className="ms-1 rounded-md border bg-background px-2 py-1 text-sm"
                value={description ?? details.description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <label className="text-xs">
              {t('music.playlistFolder')}
              <Input
                className="ms-1 rounded-md border bg-background px-2 py-1 text-sm"
                placeholder="Rock/Slovak"
                aria-label="Playlist folder"
                value={folder ?? details.folder}
                onChange={(event) => setFolder(event.target.value)}
              />
            </label>
            <label className="text-xs">
              {t('music.playlistCover')}
              <Input
                className="ms-1 rounded-md border bg-background px-2 py-1 text-sm"
                placeholder="https://…"
                aria-label="Cover image address"
                value={coverUrl ?? details.coverUrl ?? ''}
                onChange={(event) => setCoverUrl(event.target.value)}
              />
            </label>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
              onClick={() =>
                updateDetails.mutate({
                  id: openId,
                  description: description ?? details.description,
                  folder: folder ?? details.folder,
                  coverUrl: (coverUrl ?? details.coverUrl ?? '') || null,
                })
              }
            >
              {t('music.playlistSave')}
            </Button>
          </div>

          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Input
              className="rounded-md border bg-background px-2 py-1 text-sm"
              placeholder={t('music.playlistFilter')}
              aria-label={t('music.playlistFilter')}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
            <ChoiceSelect
              aria-label={t('a11y.sortBy')}
              className="rounded-md border bg-background px-2 py-1 text-sm"
              defaultValue=""
              onValueChange={(event) => {
                if (event) {
                  sortPlaylist.mutate({
                    id: openId,
                    field: event as (typeof PLAYLIST_SORT_FIELDS)[number],
                    direction: 'asc',
                  });
                }
                event = '';
              }}
            >
              <option value="">{t('music.playlistSort')}</option>
              {PLAYLIST_SORT_FIELDS.map((field) => (
                <option key={field} value={field}>
                  {field}
                </option>
              ))}
            </ChoiceSelect>
            {undoIds && (
              <Button
                variant="plain"
                size="none"
                type="button"
                className="text-xs underline"
                onClick={() => undoSort.mutate({ id: openId, trackIds: undoIds })}
              >
                {t('music.playlistUndoSort')}
              </Button>
            )}
            <Button
              variant="plain"
              size="none"
              type="button"
              className="text-xs underline"
              disabled={selected.size === 0}
              onClick={() => {
                removePositions.mutate({ id: openId, positions: [...selected] });
                setSelected(new Set());
              }}
            >
              {t('music.playlistRemoveSelected')} ({selected.size})
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="text-xs underline"
              disabled={selected.size === 0}
              onClick={() =>
                movePositions.mutate({ id: openId, positions: [...selected], targetIndex: 0 })
              }
            >
              {t('music.playlistMoveTop')}
            </Button>
          </div>

          <ul className="mb-3">
            {visibleTracks.map((track) => {
              const position = page.data.tracks.indexOf(track);
              return (
                <li key={`${track.id}-${position}`} className="flex items-center gap-2 py-1">
                  <Checkbox
                    aria-label={t('a11y.selectTrack')}
                    checked={selected.has(position)}
                    onCheckedChange={(event) => {
                      const next = new Set(selected);
                      if (event) next.add(position);
                      else next.delete(position);
                      setSelected(next);
                    }}
                  />
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    className="min-w-0 flex-1 truncate text-start text-sm hover:underline"
                    onClick={() =>
                      requestMusicPlayback({
                        trackIds: page.data.trackIds.slice(position),
                        label: page.data.name,
                      })
                    }
                  >
                    {track.title} — {track.artist}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {formatMusicDuration(track.durationMs)}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="mb-3 flex flex-wrap items-end gap-2">
            <label className="text-xs">
              {t('music.artists')}
              <Input
                className="ms-1 rounded-md border bg-background px-2 py-1 text-sm"
                value={addArtist}
                onChange={(event) => setAddArtist(event.target.value)}
              />
            </label>
            <label className="text-xs">
              {t('music.albums')}
              <Input
                className="ms-1 rounded-md border bg-background px-2 py-1 text-sm"
                value={addAlbum}
                onChange={(event) => setAddAlbum(event.target.value)}
              />
            </label>
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs"
              disabled={!addArtist && !addAlbum}
              onClick={() =>
                addSelection.mutate({
                  id: openId,
                  trackIds: [],
                  artist: addArtist || undefined,
                  album: addAlbum || undefined,
                })
              }
            >
              {t('music.playlistAddSelection')}
            </Button>
          </div>

          {(enhance.data ?? []).filter((s) => !rejected.has(s.trackId)).length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-medium">{t('music.playlistEnhance')}</p>
              {enhance.data
                ?.filter((suggestion) => !rejected.has(suggestion.trackId))
                .map((suggestion) => (
                  <div key={suggestion.trackId} className="flex items-center gap-2 py-0.5 text-sm">
                    <span className="min-w-0 flex-1 truncate">
                      {suggestion.track?.title} — {suggestion.track?.artist}
                      <span className="text-xs text-muted-foreground">
                        {' '}
                        ({suggestion.reasons.join(', ')})
                      </span>
                    </span>
                    <Button
                      variant="plain"
                      size="none"
                      type="button"
                      className="text-xs underline"
                      onClick={() =>
                        addSelection.mutate({ id: openId, trackIds: [suggestion.trackId] })
                      }
                    >
                      {t('music.playlistAccept')}
                    </Button>
                    <Button
                      variant="plain"
                      size="none"
                      type="button"
                      className="text-xs underline"
                      onClick={() => setRejected(new Set([...rejected, suggestion.trackId]))}
                    >
                      {t('music.playlistReject')}
                    </Button>
                  </div>
                ))}
            </div>
          )}

          {(directory.data ?? []).length > 0 && page.data.access === 'owner' && (
            <div className="mb-3">
              <p className="text-xs font-medium">{t('music.playlistCollaborators')}</p>
              {directory.data?.map((account) => {
                const current = details.collaborators.find((c) => c.userId === account.id);
                return (
                  <label key={account.id} className="flex items-center gap-2 py-0.5 text-sm">
                    <Checkbox
                      checked={Boolean(current)}
                      onCheckedChange={(event) => {
                        const next = event
                          ? [
                              ...details.collaborators,
                              {
                                userId: account.id,
                                name: account.name,
                                role: 'editor' as const,
                                addedAt: new Date().toISOString(),
                              },
                            ]
                          : details.collaborators.filter((c) => c.userId !== account.id);
                        setCollaborators.mutate({
                          id: openId,
                          collaborators: next.map(({ userId, name, role }) => ({
                            userId,
                            name,
                            role,
                          })),
                        });
                      }}
                    />
                    {account.name}
                    {current && (
                      <span className="text-xs text-muted-foreground">{current.role}</span>
                    )}
                  </label>
                );
              })}
            </div>
          )}

          {(history.data?.history.length ?? 0) > 0 && (
            <div className="mb-3">
              <p className="text-xs font-medium">{t('music.playlistHistory')}</p>
              {[...(history.data?.history ?? [])].reverse().map((version) => (
                <div key={version.index} className="flex items-center gap-2 py-0.5 text-xs">
                  <span className="min-w-0 flex-1 truncate">
                    {new Date(version.at).toLocaleString(getAccountLocale().locale, {
                      timeZone: getAccountLocale().timeZone,
                    })}{' '}
                    · {version.action} · {version.trackIds.length}
                    {version.diff &&
                      ` (+${version.diff.added.length} −${version.diff.removed.length}${version.diff.reordered ? ' ↕' : ''})`}
                  </span>
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    className="underline"
                    onClick={() => restoreVersion.mutate({ id: openId, index: version.index })}
                  >
                    {t('music.playlistRestoreVersion')}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(trashed.data ?? []).length > 0 && (
        <div className="border-t pt-3">
          <p className="text-xs font-medium">{t('music.playlistTrashSection')}</p>
          {trashed.data?.map((playlist) => (
            <div key={playlist.id} className="flex items-center gap-2 py-0.5 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {playlist.name} · {playlist.trash.daysLeft} {t('music.playlistTrashDays')}
              </span>
              <Button
                variant="plain"
                size="none"
                type="button"
                className="text-xs underline"
                onClick={() => restore.mutate({ id: playlist.id })}
              >
                {t('music.playlistRestore')}
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                className="text-xs underline"
                onClick={() => purge.mutate({ id: playlist.id })}
              >
                {t('music.playlistPurge')}
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
