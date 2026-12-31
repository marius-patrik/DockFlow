import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@dockflow/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { normaliseSections } from '@dockflow/lib/normalise-sections';
import { orderHomeSections } from '@dockflow/lib/order-home-sections';
import { endpointMediaUrl } from '@dockflow/lib/remote-servers/endpoint-media-url';
import { useSetting } from '@dockflow/lib/settings';
import {
  parseRecentSearches,
  pushRecentSearch,
} from '@dockflow/plugin-music/functions/music-discovery';
import { MUSIC_HOME_SECTIONS } from '@dockflow/plugin-music/functions/music-settings';
import { useQuery } from '@tanstack/react-query';
import { Play, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getMusicHost } from '../music-host/get-music-host';

/**
 * Music slice 15: Discover view — instant typo-tolerant global search
 * over the owned library (tracks/albums/artists/playlists, genre/year/
 * lossless/source filters, recent searches) plus browse-home sections
 * (quick picks, jump back in, made for you with reasons, because you
 * listened, new in library) from the local recommendation engine.
 */

const RECENT_KEY = 'dockflow.music.recentSearches';

interface TrackLike {
  id: number;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
}

function TrackRow({
  track,
  detail,
  onPlay,
}: {
  track: TrackLike;
  detail?: string;
  onPlay: (trackIds: number[], label: string) => void;
}) {
  return (
    <Button
      variant="row"
      size="sm"
      type="button"
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted"
      onClick={() => onPlay([track.id], track.title)}
    >
      {track.artworkUrl ? (
        <img
          src={endpointMediaUrl(track.artworkUrl)}
          alt=""
          className="size-8 rounded object-cover"
        />
      ) : (
        <span className="flex size-8 items-center justify-center rounded bg-muted">
          <Play className="size-3.5" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{track.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {track.artist}
          {track.album ? ` · ${track.album}` : ''}
          {detail ? ` · ${detail}` : ''}
        </span>
      </span>
    </Button>
  );
}

export function MusicDiscoveryView({
  onPlaySet,
}: {
  onPlaySet: (trackIds: number[], label: string) => void;
}) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [genre, setGenre] = useState('');
  const [source, setSource] = useState('');
  const [losslessOnly, setLosslessOnly] = useState(false);
  const [recent, setRecent] = useState<string[]>(() =>
    parseRecentSearches(readScopedMirror(RECENT_KEY)),
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const searching = debounced.length > 0 || genre !== '' || source !== '' || losslessOnly;
  const search = useQuery({
    ...trpc.music.globalSearch.queryOptions({
      query: debounced,
      types: [],
      genre,
      yearFrom: null,
      yearTo: null,
      losslessOnly,
      source,
      limit: 25,
    }),
    enabled: searching,
  });
  const home = useQuery({
    ...trpc.music.home.queryOptions({ sectionSize: 12 }),
    enabled: !searching,
  });

  const remember = (value: string) => {
    const next = pushRecentSearch(recent, value);
    setRecent(next);
    writeScopedMirror(RECENT_KEY, JSON.stringify(next));
  };

  const reasonLabel = (reason: string) => {
    if (reason.startsWith('artist:'))
      return t('music.discoverReasonArtist', { name: reason.slice(7) });
    if (reason.startsWith('genre:'))
      return t('music.discoverReasonGenre', { name: reason.slice(6) });
    return t(`music.discoverReason_${reason.replace(/-/g, '_')}`, { defaultValue: reason });
  };

  const facets = search.data?.facets;
  // music.homeSections: user order/visibility for the home sections.
  const homeOrder = orderHomeSections(
    normaliseSections(useSetting<string>('music.homeSections'), MUSIC_HOME_SECTIONS),
  );
  const homeSectionStyle = (id: (typeof homeOrder)[number]) =>
    homeOrder.includes(id) ? { order: homeOrder.indexOf(id) } : { display: 'none' as const };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('music.discoverHint')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-56 flex-1 items-center gap-2 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50">
          <Search className="size-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && query.trim()) remember(query);
            }}
            onBlur={() => {
              if (query.trim()) remember(query);
            }}
            placeholder={t('music.discoverSearchPlaceholder')}
            aria-label={t('music.discoverSearchPlaceholder')}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
          {query && (
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={t('music.discoverClear')}
              onClick={() => setQuery('')}
            >
              <X className="size-4" />
            </Button>
          )}
        </label>
        <ChoiceSelect
          value={genre}
          onValueChange={(event) => setGenre(event)}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
          aria-label={t('music.discoverGenre')}
        >
          <option value="">{t('music.discoverAllGenres')}</option>
          {(facets?.genres ?? []).map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </ChoiceSelect>
        <ChoiceSelect
          value={source}
          onValueChange={(event) => setSource(event)}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
          aria-label={t('music.discoverSource')}
        >
          <option value="">{t('music.discoverAllSources')}</option>
          {(facets?.sources ?? []).map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </ChoiceSelect>
        <label className="flex items-center gap-1 text-sm">
          <Checkbox checked={losslessOnly} onCheckedChange={(event) => setLosslessOnly(event)} />
          {t('music.discoverLossless')}
        </label>
      </div>

      {!searching && recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">{t('music.discoverRecent')}</span>
          {recent.map((entry) => (
            <Button
              variant="ghost"
              size="sm"
              key={entry}
              type="button"
              className="rounded-full border px-2 py-0.5 text-xs hover:bg-muted"
              onClick={() => setQuery(entry)}
            >
              {entry}
            </Button>
          ))}
          <Button
            variant="plain"
            size="none"
            type="button"
            className="text-xs underline"
            onClick={() => {
              setRecent([]);
              removeScopedMirror(RECENT_KEY);
            }}
          >
            {t('music.discoverClearRecent')}
          </Button>
        </div>
      )}

      {searching ? (
        <div className="flex flex-col gap-4">
          {search.isFetching && (
            <p className="text-sm text-muted-foreground">{t('music.discoverSearching')}</p>
          )}
          {search.data && debounced && (
            <>
              {search.data.tracks.length > 0 && (
                <section>
                  <h3 className="mb-1 text-sm font-medium">{t('music.discoverTracks')}</h3>
                  {search.data.tracks.map((hit) => (
                    <TrackRow key={hit.track.id} track={hit.track} onPlay={onPlaySet} />
                  ))}
                </section>
              )}
              {search.data.albums.length > 0 && (
                <section>
                  <h3 className="mb-1 text-sm font-medium">{t('music.discoverAlbums')}</h3>
                  {search.data.albums.map((album) => (
                    <p key={`${album.album}|${album.artist}`} className="px-2 py-1 text-sm">
                      {album.album}
                      <span className="text-muted-foreground">
                        {' '}
                        · {album.artist} ·{' '}
                        {t('music.discoverTrackCount', { count: album.trackCount })}
                      </span>
                    </p>
                  ))}
                </section>
              )}
              {search.data.artists.length > 0 && (
                <section>
                  <h3 className="mb-1 text-sm font-medium">{t('music.discoverArtists')}</h3>
                  {search.data.artists.map((artist) => (
                    <p key={artist.artist} className="px-2 py-1 text-sm">
                      {artist.artist}
                      <span className="text-muted-foreground">
                        {' '}
                        · {t('music.discoverTrackCount', { count: artist.trackCount })}
                      </span>
                    </p>
                  ))}
                </section>
              )}
              {search.data.playlists.length > 0 && (
                <section>
                  <h3 className="mb-1 text-sm font-medium">{t('music.discoverPlaylists')}</h3>
                  {search.data.playlists.map((hit) => (
                    <Button
                      variant="row"
                      size="sm"
                      key={hit.playlist.id}
                      type="button"
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted"
                      onClick={() => onPlaySet(hit.playlist.trackIds, hit.playlist.name)}
                    >
                      <Play className="size-3.5" /> {hit.playlist.name}
                      <span className="text-muted-foreground">
                        {t('music.discoverTrackCount', { count: hit.playlist.trackIds.length })}
                      </span>
                    </Button>
                  ))}
                </section>
              )}
              {search.data.tracks.length === 0 &&
                search.data.albums.length === 0 &&
                search.data.artists.length === 0 &&
                search.data.playlists.length === 0 && (
                  <p className="text-sm text-muted-foreground">{t('music.discoverNoResults')}</p>
                )}
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {home.isFetching && (
            <p className="text-sm text-muted-foreground">{t('music.discoverSearching')}</p>
          )}
          {home.data && home.data.libraryTracks === 0 && (
            <p className="text-sm text-muted-foreground">{t('music.discoverEmpty')}</p>
          )}
          {home.data && home.data.quickPicks.length > 0 && (
            <section style={homeSectionStyle('quickPicks')}>
              <h3 className="mb-1 flex items-center gap-1 text-sm font-medium">
                <Sparkles className="size-4" /> {t('music.discoverQuickPicks')}
              </h3>
              {home.data.quickPicks.map((track) => (
                <TrackRow key={track.id} track={track} onPlay={onPlaySet} />
              ))}
            </section>
          )}
          {home.data && home.data.jumpBackIn.length > 0 && (
            <section style={homeSectionStyle('jumpBackIn')}>
              <h3 className="mb-1 text-sm font-medium">{t('music.discoverJumpBackIn')}</h3>
              {home.data.jumpBackIn.map((track) => (
                <TrackRow key={track.id} track={track} onPlay={onPlaySet} />
              ))}
            </section>
          )}
          {home.data && home.data.madeForYou.length > 0 && (
            <section style={homeSectionStyle('madeForYou')}>
              <h3 className="mb-1 text-sm font-medium">{t('music.discoverMadeForYou')}</h3>
              {home.data.madeForYou.map((rec) => (
                <TrackRow
                  key={rec.track.id}
                  track={rec.track}
                  detail={rec.reasons.slice(0, 2).map(reasonLabel).join(' · ')}
                  onPlay={onPlaySet}
                />
              ))}
            </section>
          )}
          {home.data?.becauseYouListened.map((row) => (
            <section key={row.artist} style={homeSectionStyle('becauseYouListened')}>
              <h3 className="mb-1 text-sm font-medium">
                {t('music.discoverBecause', { artist: row.artist })}
              </h3>
              {row.tracks.map((rec) => (
                <TrackRow
                  key={rec.track.id}
                  track={rec.track}
                  detail={rec.reasons.slice(0, 2).map(reasonLabel).join(' · ')}
                  onPlay={onPlaySet}
                />
              ))}
            </section>
          ))}
          {home.data && home.data.newInLibrary.length > 0 && (
            <section style={homeSectionStyle('newInLibrary')}>
              <h3 className="mb-1 text-sm font-medium">{t('music.discoverNewInLibrary')}</h3>
              {home.data.newInLibrary.map((track) => (
                <TrackRow key={track.id} track={track} onPlay={onPlaySet} />
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
