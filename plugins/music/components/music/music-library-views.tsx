import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { ctxAttrs } from '@dockflow/lib/ctx-attrs';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { formatAbsoluteDateTime } from '@dockflow/lib/date-time/format-absolute-date-time';
import { parseTrackColumns } from '@dockflow/lib/parse-track-columns';
import { scrollTopForIndex } from '@dockflow/lib/perf/scroll-top-for-index';
import { virtualWindow } from '@dockflow/lib/perf/virtual-window';
import { endpointMediaUrl } from '@dockflow/lib/remote-servers/endpoint-media-url';
import { useSetting } from '@dockflow/lib/settings';
import { trackColumnLine } from '@dockflow/lib/track-column-line';
import { groupMusicFacet } from '@dockflow/plugin-music/functions/group-music-facet';
import { musicContextType } from '@dockflow/plugin-music/functions/music-context-type';
import {
  groupAlbums,
  groupArtists,
  type LibrarySort,
  type LibraryTrackLike,
  searchLibrary,
  sortLibraryTracks,
} from '@dockflow/plugin-music/functions/music-library';
import type { MusicFacet } from '@dockflow/plugin-music/functions/music-metadata';
import { MUSIC_PERFORMANCE_BUDGETS } from '@dockflow/plugin-music/functions/music-performance';
import type { MusicFocusTarget } from '@dockflow/plugin-music/functions/music-shell';
import { musicTargetPayload } from '@dockflow/plugin-music/functions/music-target-payload';
import { Disc3, Heart, ListPlus, Pencil, Play, SkipForward, Star, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { nextListIndex, typeaheadIndex } from '../../functions/music-accessibility';
import { formatMusicDuration } from './music-queue-playlist-views';
export type MusicLibrarySection =
  'songs' | 'albums' | 'artists' | 'genres' | 'composers' | 'years' | 'favourites' | 'recent';

export interface MusicLibraryTrack extends LibraryTrackLike {
  previewUrl: string | null;
  source: string;
}

interface Props {
  section: MusicLibrarySection;
  tracks: MusicLibraryTrack[];
  history: Array<{
    id: number;
    trackId: number | null;
    title: string;
    artist: string;
    artworkUrl: string | null;
    playedAt: string | Date;
  }>;
  onPlayContext: (tracks: MusicLibraryTrack[], index: number, label: string) => void;
  onEnqueue: (track: MusicLibraryTrack, next: boolean) => void;
  onFavourite: (track: MusicLibraryTrack) => void;
  onRemove: (track: MusicLibraryTrack) => void;
  onEditMetadata: (tracks: MusicLibraryTrack[]) => void;
  onFocusTarget?: (target: MusicFocusTarget) => void;
}

function TrackRows({
  tracks,
  label,
  onPlayContext,
  onEnqueue,
  onFavourite,
  onRemove,
  onEditMetadata,
  onFocusTarget,
}: Omit<Props, 'section' | 'history'> & { label: string }) {
  const { t } = useTranslation();
  const trackColumns = parseTrackColumns(useSetting<string>('music.trackColumns'));
  const density = useSetting<string>('music.density') === 'compact' ? 'compact' : 'comfortable';
  const artworkSize = useSetting<string>('music.artworkSize');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  // Slice 24: roving-tabindex keyboard navigation over the play
  // buttons (arrows/Home/End/PageUp/PageDown + typeahead); the shell
  // global :focus-visible ring is the focus indication.
  const [focusIndex, setFocusIndex] = useState(0);
  const playRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const typeahead = useRef<{ buffer: string; at: number }>({ buffer: '', at: 0 });
  // Slice 25: lists above the budget virtualise — own scroll
  // container, fixed 56px row pitch (52px row + 4px gap), spacer
  // geometry from the pure engine. Keyboard focus scrolls the row
  // into the window first (slice 24 roving tabindex preserved).
  const virtualised = tracks.length > MUSIC_PERFORMANCE_BUDGETS.virtualiseAboveRows;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const RowPitch = density === 'compact' ? 44 : 56;
  const ViewportHeight = 520;
  const window_ = virtualised
    ? virtualWindow({
        scrollTop,
        viewportHeight: ViewportHeight,
        rowHeight: RowPitch,
        count: tracks.length,
      })
    : { start: 0, end: tracks.length, offsetTop: 0, totalHeight: tracks.length * RowPitch };
  const focusRow = (index: number) => {
    setFocusIndex(index);
    if (virtualised && scrollRef.current) {
      const next = scrollTopForIndex({
        index,
        scrollTop: scrollRef.current.scrollTop,
        viewportHeight: ViewportHeight,
        rowHeight: RowPitch,
        count: tracks.length,
      });
      scrollRef.current.scrollTop = next;
      setScrollTop(next);
      requestAnimationFrame(() => playRefs.current[index]?.focus());
    } else {
      playRefs.current[index]?.focus();
    }
  };
  const onListKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>('[data-music-row]');
    if (!row) return;
    const current = Number(row.dataset.musicRow ?? focusIndex);
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'].includes(event.key)) {
      event.preventDefault();
      focusRow(nextListIndex(current, event.key, tracks.length));
      return;
    }
    if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const now = Date.now();
      typeahead.current = {
        buffer: now - typeahead.current.at > 800 ? event.key : typeahead.current.buffer + event.key,
        at: now,
      };
      const found = typeaheadIndex(
        tracks.map((track) => track.title),
        typeahead.current.buffer,
        current,
      );
      if (found >= 0) focusRow(found);
    }
  };
  if (tracks.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('music.libraryEmpty')}</p>;
  }
  const rendered = tracks
    .slice(window_.start, window_.end)
    .map((track, offset) => ({ track, index: window_.start + offset }));
  return (
    <div className="flex flex-col gap-1">
      {selected.size > 0 && (
        <div className="flex items-center gap-2 px-2 py-1 text-xs">
          <span>
            {selected.size} {t('music.selected')}
          </span>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="underline"
            onClick={() => onEditMetadata(tracks.filter((track) => selected.has(track.id)))}
          >
            {t('music.editMetadata')}
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="underline"
            onClick={() => setSelected(new Set())}
          >
            {t('music.clearSelection')}
          </Button>
        </div>
      )}
      <div
        ref={scrollRef}
        onScroll={virtualised ? (event) => setScrollTop(event.currentTarget.scrollTop) : undefined}
        className={virtualised ? 'overflow-y-auto' : undefined}
        style={virtualised ? { maxHeight: ViewportHeight } : undefined}
      >
        {virtualised && <div style={{ height: window_.offsetTop }} aria-hidden="true" />}
        <div className="flex flex-col gap-1">
          {rendered.map(({ track, index }) => (
            <div
              key={track.id}
              {...ctxAttrs(
                musicContextType('track'),
                musicTargetPayload({
                  kind: 'track',
                  id: String(track.id),
                  label: track.title,
                  trackIds: [track.id],
                }),
              )}
              onFocusCapture={() =>
                onFocusTarget?.({
                  kind: 'track',
                  id: String(track.id),
                  label: track.title,
                  trackIds: [track.id],
                })
              }
              className={`flex items-center gap-3 rounded-md px-2 hover:bg-muted ${density === 'compact' ? 'h-(--row-music-compact-height) py-1' : 'h-(--row-music-height) py-1.5'}`}
            >
              <Checkbox
                aria-label={t('music.selectTrack')}
                checked={selected.has(track.id)}
                onCheckedChange={() =>
                  setSelected((current) => {
                    const next = new Set(current);
                    if (next.has(track.id)) next.delete(track.id);
                    else next.add(track.id);
                    return next;
                  })
                }
              />
              {track.artworkUrl ? (
                <img
                  src={endpointMediaUrl(track.artworkUrl)}
                  alt=""
                  className={`${artworkSize === 'small' ? 'size-8' : artworkSize === 'large' ? 'size-12' : 'size-10'} rounded`}
                  loading="lazy"
                />
              ) : (
                <Disc3
                  className={`${artworkSize === 'small' ? 'size-8' : artworkSize === 'large' ? 'size-12' : 'size-10'} shrink-0 text-muted-foreground`}
                />
              )}
              <Button
                variant="plain"
                size="none"
                type="button"
                data-music-row={index}
                ref={(element) => {
                  playRefs.current[index] = element;
                }}
                tabIndex={index === Math.min(focusIndex, tracks.length - 1) ? 0 : -1}
                aria-label={`${t('music.play')}: ${track.title} — ${track.artist}`}
                className="min-w-0 flex-1 text-start"
                onFocus={() => setFocusIndex(index)}
                onKeyDown={onListKeyDown}
                onClick={() => onPlayContext(tracks, index, label)}
              >
                <span className="block truncate text-sm font-medium">{track.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {trackColumnLine(track, trackColumns, formatMusicDuration)}
                </span>
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('music.playNext')}
                onClick={() => onEnqueue(track, true)}
              >
                <SkipForward className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('music.addToQueue')}
                onClick={() => onEnqueue(track, false)}
              >
                <ListPlus className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('music.favourite')}
                onClick={() => onFavourite(track)}
              >
                <Heart className={`size-4 ${track.favourite ? 'fill-current' : ''}`} />
              </Button>
              {(track.rating ?? 0) > 0 && (
                <span className="flex items-center gap-0.5 text-xs">
                  <Star className="size-3 fill-current" />
                  {track.rating}
                </span>
              )}
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('music.editMetadata')}
                onClick={() => onEditMetadata([track])}
              >
                <Pencil className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="default"
                type="button"
                aria-label={t('music.removeTrack')}
                onClick={() => onRemove(track)}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>
        {virtualised && (
          <div
            style={{ height: Math.max(0, window_.totalHeight - window_.end * RowPitch) }}
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  );
}

export function MusicLibraryView(props: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<LibrarySort>('title');
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const visible = useMemo(() => {
    let tracks = props.tracks;
    if (props.section === 'favourites') tracks = tracks.filter((track) => track.favourite);
    return sortLibraryTracks(searchLibrary(tracks, query), sort);
  }, [props.tracks, props.section, query, sort]);

  const albums = useMemo(() => groupAlbums(visible), [visible]);
  const artists = useMemo(() => groupArtists(visible), [visible]);
  const facet: MusicFacet | null =
    props.section === 'genres'
      ? 'genre'
      : props.section === 'composers'
        ? 'composer'
        : props.section === 'years'
          ? 'year'
          : null;
  const facetGroups = useMemo(
    () => (facet ? groupMusicFacet(visible, facet) : []),
    [visible, facet],
  );
  const decadeGroups = useMemo(
    () => (props.section === 'years' ? groupMusicFacet(visible, 'decade') : []),
    [visible, props.section],
  );
  const byId = new Map(props.tracks.map((track) => [track.id, track]));
  const recentTracks = props.history
    .map((entry) => (entry.trackId != null ? byId.get(entry.trackId) : undefined))
    .filter((track): track is MusicLibraryTrack => Boolean(track));

  return (
    <section className="mb-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">{t(`music.${props.section}`)}</p>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('music.searchLibrary')}
          aria-label={t('music.searchLibrary')}
          className="min-w-40 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
        />
        <ChoiceSelect
          value={sort}
          onValueChange={(event) => setSort(event as LibrarySort)}
          aria-label={t('music.sort')}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
        >
          {(
            [
              'title',
              'artist',
              'album',
              'year',
              'genre',
              'rating',
              'duration',
              'dateAdded',
            ] as const
          ).map((value) => (
            <option key={value} value={value}>
              {t(`music.sort_${value}`)}
            </option>
          ))}
        </ChoiceSelect>
      </div>

      {(props.section === 'songs' || props.section === 'favourites') && (
        <TrackRows {...props} tracks={visible} label={t(`music.${props.section}`)} />
      )}

      {props.section === 'recent' && (
        <>
          <p className="mb-2 text-sm font-medium">{t('music.recentlyPlayed')}</p>
          {props.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('music.noHistory')}</p>
          ) : (
            <div className="mb-4 flex flex-col gap-1">
              {props.history.map((entry, index) => (
                <Button
                  variant="ghost"
                  size="default"
                  key={entry.id}
                  type="button"
                  className="flex items-center gap-3 rounded-md px-2 py-1.5 text-start hover:bg-muted"
                  onClick={() => {
                    const track = entry.trackId != null ? byId.get(entry.trackId) : undefined;
                    if (track)
                      props.onPlayContext(
                        recentTracks,
                        recentTracks.indexOf(track),
                        t('music.recent'),
                      );
                    else void index;
                  }}
                >
                  {entry.artworkUrl ? (
                    <img
                      src={endpointMediaUrl(entry.artworkUrl)}
                      alt=""
                      className="size-8 rounded"
                      loading="lazy"
                    />
                  ) : (
                    <Disc3 className="size-8 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{entry.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {entry.artist}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatAbsoluteDateTime(
                      entry.playedAt,
                      getAccountLocale().locale,
                      getAccountLocale().timeZone,
                    )}
                  </span>
                </Button>
              ))}
            </div>
          )}
          <p className="mb-2 text-sm font-medium">{t('music.recentlyAdded')}</p>
          <TrackRows
            {...props}
            tracks={sortLibraryTracks(visible, 'dateAdded').slice(0, 50)}
            label={t('music.recentlyAdded')}
          />
        </>
      )}

      {props.section === 'albums' && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
          {albums.map((album) => (
            <div
              key={album.key}
              {...ctxAttrs(
                musicContextType('album'),
                musicTargetPayload({
                  kind: 'album',
                  id: album.key,
                  label: album.album,
                  trackIds: album.tracks.map((track) => track.id),
                }),
              )}
              onFocusCapture={() =>
                props.onFocusTarget?.({
                  kind: 'album',
                  id: album.key,
                  label: album.album,
                  trackIds: album.tracks.map((track) => track.id),
                })
              }
              className="rounded-lg border p-2"
            >
              {album.artworkUrl ? (
                <img
                  src={endpointMediaUrl(album.artworkUrl)}
                  alt=""
                  className="mb-2 aspect-square w-full rounded object-cover"
                  loading="lazy"
                />
              ) : (
                <Disc3 className="mb-2 size-full text-muted-foreground" />
              )}
              <p className="truncate text-sm font-medium">{album.album}</p>
              <p className="truncate text-xs text-muted-foreground">
                {album.artist} · {album.tracks.length} ·{' '}
                {formatMusicDuration(album.totalDurationMs)}
              </p>
              <div className="mt-1 flex gap-2 text-xs">
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="flex items-center gap-1 underline"
                  onClick={() => props.onPlayContext(album.tracks, 0, album.album)}
                >
                  <Play className="size-3" /> {t('music.playAll')}
                </Button>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="underline"
                  onClick={() => setOpenGroup(openGroup === album.key ? null : album.key)}
                >
                  {t('music.tracks')}
                </Button>
              </div>
              {openGroup === album.key && (
                <div className="mt-2">
                  <TrackRows {...props} tracks={album.tracks} label={album.album} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {props.section === 'artists' && (
        <div className="flex flex-col gap-2">
          {artists.map((artist) => (
            <div
              key={artist.key}
              {...ctxAttrs(
                musicContextType('artist'),
                musicTargetPayload({
                  kind: 'artist',
                  id: artist.key,
                  label: artist.artist,
                  trackIds: artist.tracks.map((track) => track.id),
                }),
              )}
              onFocusCapture={() =>
                props.onFocusTarget?.({
                  kind: 'artist',
                  id: artist.key,
                  label: artist.artist,
                  trackIds: artist.tracks.map((track) => track.id),
                })
              }
              className="rounded-lg border p-2"
            >
              <div className="flex items-center gap-3">
                {artist.artworkUrl ? (
                  <img
                    src={endpointMediaUrl(artist.artworkUrl)}
                    alt=""
                    className="size-10 rounded-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <Disc3 className="size-10 shrink-0 text-muted-foreground" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{artist.artist}</p>
                  <p className="text-xs text-muted-foreground">
                    {artist.tracks.length} {t('music.tracks')} · {artist.albumCount}{' '}
                    {t('music.albums')} · {formatMusicDuration(artist.totalDurationMs)}
                  </p>
                </div>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="flex items-center gap-1 text-xs underline"
                  onClick={() => props.onPlayContext(artist.tracks, 0, artist.artist)}
                >
                  <Play className="size-3" /> {t('music.playAll')}
                </Button>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="text-xs underline"
                  onClick={() => setOpenGroup(openGroup === artist.key ? null : artist.key)}
                >
                  {t('music.tracks')}
                </Button>
              </div>
              {openGroup === artist.key && (
                <div className="mt-2">
                  <TrackRows {...props} tracks={artist.tracks} label={artist.artist} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {facet && (
        <div className="flex flex-col gap-2">
          {props.section === 'years' && decadeGroups.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {decadeGroups.map((group) => (
                <Button
                  variant="plain"
                  size="none"
                  key={group.key}
                  type="button"
                  className="rounded-full border px-2 py-1 text-xs"
                  onClick={() => props.onPlayContext(group.tracks, 0, group.label)}
                >
                  {group.label} · {group.tracks.length}
                </Button>
              ))}
            </div>
          )}
          {facetGroups.map((group) => (
            <div key={group.key} className="rounded-lg border p-2">
              <div className="flex items-center gap-3">
                {group.artworkUrl ? (
                  <img
                    src={endpointMediaUrl(group.artworkUrl)}
                    alt=""
                    className="size-10 rounded object-cover"
                    loading="lazy"
                  />
                ) : (
                  <Disc3 className="size-10 shrink-0 text-muted-foreground" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{group.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {group.tracks.length} {t('music.tracks')} ·{' '}
                    {formatMusicDuration(group.totalDurationMs)}
                  </p>
                </div>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="flex items-center gap-1 text-xs underline"
                  onClick={() => props.onPlayContext(group.tracks, 0, group.label)}
                >
                  <Play className="size-3" /> {t('music.playAll')}
                </Button>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="text-xs underline"
                  onClick={() => setOpenGroup(openGroup === group.key ? null : group.key)}
                >
                  {t('music.tracks')}
                </Button>
              </div>
              {openGroup === group.key && (
                <div className="mt-2">
                  <TrackRows {...props} tracks={group.tracks} label={group.label} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
