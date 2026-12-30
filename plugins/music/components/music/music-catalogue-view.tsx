import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { useQuery } from '@tanstack/react-query';
import { Disc3, Heart, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { addToWishlist } from '@/lib/add-to-wishlist';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { WishlistEntry } from '@/lib/music-catalogue-depth';
import { parseWishlist } from '@/lib/parse-wishlist';
import { useTRPC } from '@/lib/trpc';

const WISHLIST_KEY = 'dockflow.music.wishlist';

function loadWishlist(): WishlistEntry[] {
  try {
    return parseWishlist(JSON.parse(readScopedMirror(WISHLIST_KEY) ?? '[]'));
  } catch (error) {
    ignoreCaughtError('read music wishlist', error, 'an unreadable wishlist reads as empty');
    return [];
  }
}

/**
 * Catalogue depth (slice 35): provider status (Discogs needs a
 * token), artist catalogue page with grouped discography, album
 * page with tracklist, and the wishlist with owned/wanted matching
 * against the library — even with nothing owned.
 */
export function MusicCatalogueView() {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const [artistInput, setArtistInput] = useState('');
  const [artistQuery, setArtistQuery] = useState('');
  const [albumQuery, setAlbumQuery] = useState<{ artist: string; album: string } | null>(null);
  const [wishlist, setWishlist] = useState<WishlistEntry[]>(loadWishlist);

  useEffect(() => {
    writeScopedMirror(WISHLIST_KEY, JSON.stringify(wishlist));
  }, [wishlist]);

  const providers = useQuery(trpc.music.catalogueProviders.queryOptions());
  const artist = useQuery({
    ...trpc.music.catalogueArtist.queryOptions({ name: artistQuery }),
    enabled: artistQuery.length > 0,
  });
  const album = useQuery({
    ...trpc.music.catalogueAlbum.queryOptions(albumQuery ?? {}),
    enabled: Boolean(albumQuery),
  });
  const wishlistCheck = useQuery({
    ...trpc.music.wishlistCheck.queryOptions({ entries: wishlist }),
    enabled: wishlist.length > 0,
  });
  const statusByKey = new Map(
    (wishlistCheck.data?.entries ?? []).map((entry) => [entry.key, entry.state]),
  );

  const wishFor = (title: string, artistName: string, albumTitle: string) => {
    setWishlist(
      (current) =>
        addToWishlist(current, {
          title,
          artist: artistName,
          album: albumTitle,
          isrc: null,
          providers: ['musicbrainz'],
          externalRefs: [],
          note: '',
        }).entries,
    );
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      <div>
        <p className="text-sm font-medium">{t('music.catalogue')}</p>
        <p className="text-xs text-muted-foreground">{t('music.catalogueHint')}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {(providers.data ?? []).map((provider) => (
            <span key={provider.id} className="rounded-full border px-2 py-0.5 text-xs">
              {provider.id}:{' '}
              {provider.state === 'ready'
                ? t('music.catalogueProviderReady')
                : t('music.catalogueProviderNeedsKey', { env: provider.env ?? '' })}
            </span>
          ))}
        </div>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setArtistQuery(artistInput.trim());
        }}
      >
        <input
          value={artistInput}
          onChange={(event) => setArtistInput(event.target.value)}
          placeholder={t('music.catalogueArtistPlaceholder')}
          aria-label={t('music.catalogueArtistPlaceholder')}
          className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
        />
        <Button
          variant="plain"
          size="none"
          type="submit"
          className="flex items-center gap-1 rounded-md border px-2 text-sm"
        >
          <Search className="size-4" /> {t('music.search')}
        </Button>
      </form>

      {artist.data?.artist && (
        <div>
          <p className="text-base font-semibold">{artist.data.artist.name}</p>
          <p className="text-xs text-muted-foreground">
            {[
              artist.data.artist.type,
              artist.data.artist.area || artist.data.artist.country,
              artist.data.artist.beginYear,
              artist.data.artist.disambiguation,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {artist.data.artist.aliases.length > 0 && (
            <p className="text-xs">
              {t('music.catalogueAliases')}: {artist.data.artist.aliases.join(', ')}
            </p>
          )}
          {(['album', 'ep', 'single', 'other'] as const).map((group) =>
            artist.data.discography[group].length > 0 ? (
              <div key={group} className="mt-2">
                <p className="text-sm font-medium">{t(`music.catalogueGroup_${group}`)}</p>
                <ul className="flex flex-col">
                  {artist.data.discography[group].map((entry) => (
                    <li key={entry.id} className="flex items-center gap-2 py-0.5 text-sm">
                      <Disc3 className="size-4 shrink-0" />
                      <Button
                        variant="plain"
                        size="none"
                        type="button"
                        className="min-w-0 flex-1 truncate text-start underline-offset-2 hover:underline"
                        onClick={() =>
                          setAlbumQuery({
                            artist: artist.data.artist?.name ?? '',
                            album: entry.title,
                          })
                        }
                      >
                        {entry.title}
                        {entry.year ? ` (${entry.year})` : ''}
                        {entry.secondaryTypes.length > 0
                          ? ` · ${entry.secondaryTypes.join(', ')}`
                          : ''}
                      </Button>
                      <Button
                        variant="ghost"
                        size="default"
                        type="button"
                        aria-label={t('music.catalogueAddWishlist')}
                        onClick={() =>
                          wishFor(entry.title, artist.data.artist?.name ?? '', entry.title)
                        }
                      >
                        <Heart className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </div>
      )}
      {artistQuery && artist.isSuccess && !artist.data?.artist && (
        <p className="text-sm text-muted-foreground">{t('music.catalogueNoArtist')}</p>
      )}

      {album.data && (
        <div className="rounded-md border p-3">
          <p className="text-sm font-semibold">
            {album.data.title} — {album.data.artist}
          </p>
          <p className="text-xs text-muted-foreground">
            {[
              album.data.date,
              album.data.country,
              album.data.label,
              album.data.catalogueNumber,
              album.data.barcode,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <ol className="mt-2 flex flex-col">
            {album.data.tracks.map((track) => (
              <li
                key={`${track.medium}-${track.position}-${track.recordingId}`}
                className="flex items-center gap-2 py-0.5 text-sm"
              >
                <span className="w-8 text-xs text-muted-foreground">
                  {track.medium}.{track.position}
                </span>
                <span className="min-w-0 flex-1 truncate">{track.title}</span>
                {track.lengthMs !== null && (
                  <span className="text-xs text-muted-foreground">
                    {Math.floor(track.lengthMs / 60000)}:
                    {String(Math.floor((track.lengthMs % 60000) / 1000)).padStart(2, '0')}
                  </span>
                )}
                <Button
                  variant="ghost"
                  size="default"
                  type="button"
                  aria-label={t('music.catalogueAddWishlist')}
                  onClick={() =>
                    wishFor(
                      track.title,
                      track.artist || album.data?.artist || '',
                      album.data?.title ?? '',
                    )
                  }
                >
                  <Heart className="size-4" />
                </Button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div>
        <p className="text-sm font-medium">
          {t('music.catalogueWishlist')}
          {wishlistCheck.data
            ? ` · ${t('music.catalogueWishlistOwned', { count: wishlistCheck.data.owned })}`
            : ''}
        </p>
        {wishlist.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('music.catalogueWishlistEmpty')}</p>
        ) : (
          <ul className="flex flex-col">
            {wishlist.map((entry) => (
              <li key={entry.key} className="flex items-center gap-2 py-0.5 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {entry.artist} — {entry.title}
                </span>
                <span className="rounded-full border px-2 py-0.5 text-xs">
                  {statusByKey.get(entry.key) === 'owned'
                    ? t('music.catalogueOwned')
                    : t('music.catalogueWanted')}
                </span>
                <Button
                  variant="ghost"
                  size="default"
                  type="button"
                  aria-label={t('music.catalogueRemoveWishlist')}
                  onClick={() =>
                    setWishlist((current) => current.filter((item) => item.key !== entry.key))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
