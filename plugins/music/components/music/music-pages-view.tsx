import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { fetchAllKeysetPages } from '@dockflow/lib/fetch-all-keyset-pages';
import { endpointMediaUrl } from '@dockflow/lib/remote-servers/endpoint-media-url';
import {
  alphabetJumpIndex,
  applyFilterChips,
  BROWSING_COLUMNS,
  browsingColumnValue,
  type FilterChip,
  type FolderNode,
  parseGridDensity,
  parseVisibleColumns,
} from '@dockflow/plugin-music/functions/music-browsing-depth';
import { requestMusicPlayback } from '@dockflow/plugin-music/functions/request-music-playback';
import { useQuery } from '@tanstack/react-query';
import { Folder, Play } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getMusicHost } from '../music-host/get-music-host';

type PageRef =
  | { kind: 'artist'; name: string }
  | { kind: 'album'; album: string; artist: string }
  | { kind: 'genre'; name: string }
  | { kind: 'composer'; name: string }
  | null;

const CHIPS: FilterChip[] = ['lossless', 'favourites', 'downloaded', 'explicit', 'clean'];

function FolderRows({ nodes, depth }: { nodes: FolderNode[]; depth: number }) {
  const { t } = useTranslation();
  return (
    <>
      {nodes.map((node) => (
        <div key={node.path}>
          <div
            className="flex items-center gap-2 py-0.5 text-sm"
            style={{ paddingInlineStart: depth * 16 }}
          >
            <Folder className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{node.name}</span>
            <span className="text-xs text-muted-foreground">{node.trackCount}</span>
            <Button
              variant="plain"
              size="none"
              type="button"
              aria-label={t('music.pagesPlayFolder')}
              className="rounded-md border px-1.5 py-0.5"
              onClick={() => requestMusicPlayback({ trackIds: node.trackIds, label: node.name })}
            >
              <Play className="size-3.5" />
            </Button>
          </div>
          <FolderRows nodes={node.children} depth={depth + 1} />
        </div>
      ))}
    </>
  );
}

/**
 * Browsing depth (slice 36): album/artist/genre/composer pages,
 * album-vs-track artist toggle, filter chips, column chooser, grid
 * density, alphabet scrubber and the folders tree.
 */
export function MusicPagesView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const client = { music: getMusicHost().useMusicClient() };
  const [mode, setMode] = useState<'album' | 'track'>('album');
  const [page, setPage] = useState<PageRef>(null);
  const [chips, setChips] = useState<FilterChip[]>([]);
  const [decade, setDecade] = useState<number | null>(null);
  const [columns, setColumns] = useState(() =>
    parseVisibleColumns(readScopedMirror('dockflow.music.browsingColumns')),
  );
  const [density, setDensity] = useState(() =>
    parseGridDensity(readScopedMirror('dockflow.music.gridDensity')),
  );
  const listRef = useRef<HTMLDivElement | null>(null);

  const artists = useQuery(trpc.music.browsingArtists.queryOptions({ mode }));
  const library = useQuery({
    queryKey: trpc.music.library.queryKey(),
    queryFn: () =>
      fetchAllKeysetPages((cursor) =>
        client.music.library.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
  });
  const folders = useQuery(trpc.music.folderTree.queryOptions());
  const artist = useQuery({
    ...trpc.music.artistPage.queryOptions({ name: page?.kind === 'artist' ? page.name : '' }),
    enabled: page?.kind === 'artist',
  });
  const album = useQuery({
    ...trpc.music.albumPage.queryOptions(
      page?.kind === 'album' ? { album: page.album, artist: page.artist } : { album: '' },
    ),
    enabled: page?.kind === 'album',
  });
  const genre = useQuery({
    ...trpc.music.genrePage.queryOptions({ name: page?.kind === 'genre' ? page.name : '' }),
    enabled: page?.kind === 'genre',
  });
  const composer = useQuery({
    ...trpc.music.composerPage.queryOptions({
      name: page?.kind === 'composer' ? page.name : '',
    }),
    enabled: page?.kind === 'composer',
  });

  const filtered = useMemo(
    () =>
      applyFilterChips(
        (library.data ?? []).map((track) => ({
          ...track,
          downloaded: track.residency !== 'remote',
        })),
        chips,
        decade,
      ),
    [library.data, chips, decade],
  );
  const jump = alphabetJumpIndex((artists.data ?? []).map((group) => group.name));
  const decades = useMemo(
    () =>
      [
        ...new Set(
          (library.data ?? [])
            .map((track) => (track.year ? Math.floor(track.year / 10) * 10 : null))
            .filter((value): value is number => value !== null),
        ),
      ].sort(),
    [library.data],
  );

  const toggleChip = (chip: FilterChip) =>
    setChips((current) =>
      current.includes(chip) ? current.filter((entry) => entry !== chip) : [...current, chip],
    );

  return (
    <div className="flex flex-col gap-4 p-4">
      <div>
        <p className="text-sm font-medium">{t('music.pages')}</p>
        <p className="text-xs text-muted-foreground">{t('music.pagesHint')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {(['album', 'track'] as const).map((value) => (
          <Button
            variant="secondary"
            size="sm"
            key={value}
            type="button"
            aria-pressed={mode === value}
            data-highlight-active={mode === value || undefined}
            onClick={() => setMode(value)}
            className={`rounded-full border px-2 py-0.5 text-xs ${mode === value ? 'font-medium' : ''}`}
          >
            {t(value === 'album' ? 'music.pagesAlbumArtists' : 'music.pagesTrackArtists')}
          </Button>
        ))}
        <span className="mx-1 text-xs text-muted-foreground">|</span>
        {CHIPS.map((chip) => (
          <Button
            variant="secondary"
            size="sm"
            key={chip}
            type="button"
            aria-pressed={chips.includes(chip)}
            data-highlight-active={chips.includes(chip) || undefined}
            onClick={() => toggleChip(chip)}
            className={`rounded-full border px-2 py-0.5 text-xs ${chips.includes(chip) ? 'font-medium' : ''}`}
          >
            {t(`music.pagesChip_${chip}`)}
          </Button>
        ))}
        {decades.map((value) => (
          <Button
            variant="secondary"
            size="sm"
            key={value}
            type="button"
            aria-pressed={decade === value}
            data-highlight-active={decade === value || undefined}
            onClick={() => setDecade(decade === value ? null : value)}
            className={`rounded-full border px-2 py-0.5 text-xs ${decade === value ? 'font-medium' : ''}`}
          >
            {value}s
          </Button>
        ))}
        <ChoiceSelect
          aria-label={t('music.pagesDensity')}
          value={density.density}
          onValueChange={(event) => {
            const next = parseGridDensity(event);
            setDensity(next);
            writeScopedMirror('dockflow.music.gridDensity', next.density);
          }}
          className="rounded-md border bg-background px-1 py-0.5 text-xs"
        >
          <option value="compact">{t('music.pagesDensityCompact')}</option>
          <option value="comfortable">{t('music.pagesDensityComfortable')}</option>
          <option value="large">{t('music.pagesDensityLarge')}</option>
        </ChoiceSelect>
      </div>

      <div className="flex flex-wrap gap-1">
        {BROWSING_COLUMNS.map((column) => (
          <label key={column} className="flex items-center gap-1 text-xs">
            <Checkbox
              checked={columns.includes(column)}
              disabled={column === 'title'}
              onCheckedChange={() => {
                const next = parseVisibleColumns(
                  columns.includes(column)
                    ? columns.filter((entry) => entry !== column)
                    : [...columns, column],
                );
                setColumns(next);
                writeScopedMirror('dockflow.music.browsingColumns', next.join(','));
              }}
            />
            {t(`music.pagesColumn_${column}`)}
          </label>
        ))}
      </div>

      <div className="flex gap-3">
        <div ref={listRef} className="max-h-96 min-w-0 flex-1 overflow-y-auto">
          {(artists.data ?? []).map((group, index) => (
            <Button
              variant="row"
              size="sm"
              key={group.name}
              type="button"
              data-jump-index={index}
              onClick={() => setPage({ kind: 'artist', name: group.name })}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-start text-sm hover:bg-muted"
            >
              {group.artworkUrl ? (
                <img
                  src={endpointMediaUrl(group.artworkUrl)}
                  alt=""
                  className="rounded"
                  style={{ width: density.artworkPx / 3, height: density.artworkPx / 3 }}
                />
              ) : null}
              <span className="min-w-0 flex-1 truncate">{group.name}</span>
              <span className="text-xs text-muted-foreground">
                {group.albumCount} · {group.trackCount}
              </span>
            </Button>
          ))}
          {(artists.data ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">{t('music.pagesEmpty')}</p>
          )}
        </div>
        <div className="flex flex-col gap-0.5">
          {jump.map((entry) => (
            <Button
              variant="ghost"
              size="sm"
              key={entry.letter}
              type="button"
              className="rounded px-1 text-xs text-muted-foreground hover:bg-muted"
              onClick={() =>
                listRef.current
                  ?.querySelector(`[data-jump-index="${entry.index}"]`)
                  ?.scrollIntoView({ block: 'start' })
              }
            >
              {entry.letter}
            </Button>
          ))}
        </div>
      </div>

      {page?.kind === 'artist' && artist.data && (
        <section className="rounded-lg border p-3">
          <p className="font-medium">{artist.data.artist}</p>
          <p className="text-xs text-muted-foreground">
            {artist.data.genres.join(', ')} · {artist.data.trackCount}
          </p>
          <p className="mt-2 text-xs font-medium">{t('music.pagesTopTracks')}</p>
          {artist.data.topTracks.map((track) => (
            <p key={track.id} className="text-sm">
              {track.title} <span className="text-xs text-muted-foreground">{track.album}</span>
            </p>
          ))}
          <p className="mt-2 text-xs font-medium">{t('music.pagesAlbums')}</p>
          {[...artist.data.albums, ...artist.data.singlesAndEps].map((entry) => (
            <Button
              variant="plain"
              size="none"
              key={entry.album}
              type="button"
              className="block text-start text-sm hover:underline"
              onClick={() =>
                setPage({ kind: 'album', album: entry.album, artist: artist.data?.artist ?? '' })
              }
            >
              {entry.album} {entry.year ? `(${entry.year})` : ''} · {entry.trackCount}
            </Button>
          ))}
          {artist.data.appearsOn.length > 0 && (
            <>
              <p className="mt-2 text-xs font-medium">{t('music.pagesAppearsOn')}</p>
              {artist.data.appearsOn.map((track) => (
                <p key={track.id} className="text-sm">
                  {track.title} — {track.artist}
                </p>
              ))}
            </>
          )}
          {artist.data.similarArtists.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              {t('music.pagesSimilar')}:{' '}
              {artist.data.similarArtists.map((entry) => entry.name).join(', ')}
            </p>
          )}
        </section>
      )}

      {page?.kind === 'album' && album.data && (
        <section className="rounded-lg border p-3">
          <p className="font-medium">
            {album.data.album} — {album.data.artist}
          </p>
          <p className="text-xs text-muted-foreground">
            {[
              ...album.data.credits.genres,
              ...album.data.credits.years.map(String),
              ...album.data.credits.labels,
              ...album.data.credits.catalogueNumbers,
            ].join(' · ')}
          </p>
          {album.data.discs.map((disc) => (
            <div key={disc.discNo}>
              {(album.data?.discs.length ?? 0) > 1 && (
                <p className="mt-2 text-xs font-medium">
                  {t('music.pagesDisc')} {disc.discNo}
                </p>
              )}
              {disc.tracks.map((track) => (
                <p key={track.id} className="text-sm">
                  {track.trackNo ?? ''}. {track.title}
                </p>
              ))}
            </div>
          ))}
          {album.data.moreByArtist.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              {t('music.pagesMoreByArtist')}:{' '}
              {album.data.moreByArtist.map((entry) => entry.album).join(', ')}
            </p>
          )}
        </section>
      )}

      {(page?.kind === 'genre' || page?.kind === 'composer') && (
        <section className="rounded-lg border p-3">
          <p className="font-medium">
            {page.kind === 'genre' ? genre.data?.genre : composer.data?.composer}
          </p>
          {page.kind === 'genre' &&
            genre.data?.albums.map((entry) => (
              <Button
                variant="plain"
                size="none"
                key={`${entry.artist}-${entry.album}`}
                type="button"
                className="block text-start text-sm hover:underline"
                onClick={() => setPage({ kind: 'album', album: entry.album, artist: entry.artist })}
              >
                {entry.album} — {entry.artist}
              </Button>
            ))}
          {page.kind === 'composer' &&
            composer.data?.works.map((work) => (
              <p key={work.work} className="text-sm">
                {work.work} · {work.tracks.length}
              </p>
            ))}
        </section>
      )}

      <section>
        <p className="text-sm font-medium">{t('music.pagesFiltered')}</p>
        <div className="overflow-x-auto">
          <table className="text-sm">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column} className="px-2 py-1 text-start text-xs text-muted-foreground">
                    {t(`music.pagesColumn_${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 100).map((track) => (
                <tr key={track.id}>
                  {columns.map((column) => (
                    <td key={column} className="max-w-48 truncate px-2 py-0.5">
                      {column === 'artist' ? (
                        <Button
                          variant="plain"
                          size="none"
                          type="button"
                          className="hover:underline"
                          onClick={() => setPage({ kind: 'artist', name: track.artist })}
                        >
                          {browsingColumnValue(track, column)}
                        </Button>
                      ) : column === 'album' ? (
                        <Button
                          variant="plain"
                          size="none"
                          type="button"
                          className="hover:underline"
                          onClick={() =>
                            setPage({ kind: 'album', album: track.album, artist: track.artist })
                          }
                        >
                          {browsingColumnValue(track, column)}
                        </Button>
                      ) : (
                        browsingColumnValue(track, column)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <p className="text-sm font-medium">{t('music.pagesFolders')}</p>
        {(folders.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('music.pagesFoldersEmpty')}</p>
        ) : (
          <FolderRows nodes={folders.data ?? []} depth={0} />
        )}
      </section>
    </div>
  );
}
