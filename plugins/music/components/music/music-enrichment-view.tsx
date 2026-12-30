import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { Button } from '@dockflow/lib/components/ui/button';
import { useQuery } from '@tanstack/react-query';
import { Bell, BookOpen, Check, Play, Search, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import type { FollowedArtist } from '@/lib/music-enrichment';
import { parseFollowedArtists } from '@/lib/parse-followed-artists';
import { toggleFollowedArtist } from '@/lib/toggle-followed-artist';
import { useTRPC } from '@/lib/trpc';

/**
 * Music slice 16: Enrichment view — artist pages (bio/image from
 * Wikidata/Wikipedia, discography completeness + missing albums vs
 * MusicBrainz, related + locally similar artists), follow-artist
 * new-release alerts, album credits + booklet images, release-variant
 * groups, explicit/clean badges and own-stats popularity.
 */

const FOLLOWED_KEY = 'dockflow.music.followedArtists';

function Badge({ kind }: { kind: 'explicit' | 'clean' | null }) {
  const { t } = useTranslation();
  if (!kind) return null;
  return (
    <span className="rounded border px-1 text-mini font-medium uppercase text-muted-foreground">
      {t(kind === 'explicit' ? 'music.enrichExplicit' : 'music.enrichClean')}
    </span>
  );
}

export function MusicEnrichmentView({
  onPlaySet,
}: {
  onPlaySet: (trackIds: number[], label: string) => void;
}) {
  const { t } = useTranslation();
  const trpc = { music: getMusicHost().useMusicApi() };
  const [artistInput, setArtistInput] = useState('');
  const [artist, setArtist] = useState('');
  const [creditsFor, setCreditsFor] = useState<{ artist: string; album: string } | null>(null);
  const [followed, setFollowed] = useState<FollowedArtist[]>(() =>
    parseFollowedArtists(readScopedMirror(FOLLOWED_KEY)),
  );

  const overview = useQuery({
    ...trpc.music.enrichmentOverview.queryOptions({ popularityLimit: 15 }),
  });
  const page = useQuery({
    ...trpc.music.enrichmentArtistPage.queryOptions({ artist, mbid: null }),
    enabled: artist.length > 0,
  });
  const alerts = useQuery({
    ...trpc.music.followedNewReleases.queryOptions({ followed }),
    enabled: followed.length > 0,
  });
  const credits = useQuery({
    ...trpc.music.albumCredits.queryOptions(creditsFor ?? { artist: '', album: '' }),
    enabled: creditsFor !== null,
  });

  const toggleFollow = (name: string, mbid: string | null) => {
    const next = toggleFollowedArtist(followed, { name, mbid }, new Date().toISOString());
    setFollowed(next);
    writeScopedMirror(FOLLOWED_KEY, JSON.stringify(next));
  };
  const isFollowed = (name: string) =>
    followed.some((entry) => entry.name.toLowerCase() === name.toLowerCase());
  const openArtist = (name: string) => {
    setArtist(name);
    setArtistInput(name);
    setCreditsFor(null);
  };

  const data = page.data;
  const alertCount =
    alerts.data?.alerts.reduce((sum, alert) => sum + alert.releases.length, 0) ?? 0;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('music.enrichHint')}</p>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (artistInput.trim()) openArtist(artistInput.trim());
        }}
      >
        <label className="flex min-w-56 flex-1 items-center gap-2 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50">
          <Search className="size-4 text-muted-foreground" />
          <input
            value={artistInput}
            onChange={(event) => setArtistInput(event.target.value)}
            placeholder={t('music.enrichArtistPlaceholder')}
            aria-label={t('music.enrichArtistPlaceholder')}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
        <Button
          variant="default"
          size="default"
          type="submit"
          className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground"
        >
          {t('music.enrichOpen')}
        </Button>
      </form>

      {(overview.data?.artists.length ?? 0) > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {overview.data?.artists.slice(0, 24).map((entry) => (
            <Button
              variant="secondary"
              size="sm"
              key={entry.artist}
              type="button"
              aria-current={artist === entry.artist || undefined}
              data-highlight-active={artist === entry.artist || undefined}
              onClick={() => openArtist(entry.artist)}
              className={`rounded-full border px-2 py-0.5 text-xs hover:bg-muted ${artist === entry.artist ? 'font-medium' : ''}`}
            >
              {entry.artist}
              <span className="text-muted-foreground"> · {entry.tracks}</span>
            </Button>
          ))}
        </div>
      )}

      {followed.length > 0 && (
        <section>
          <h3 className="mb-1 flex items-center gap-1 text-sm font-medium">
            <Bell className="size-4" /> {t('music.enrichAlerts')}
            {alertCount > 0 && <span className="text-muted-foreground">({alertCount})</span>}
          </h3>
          {alerts.isFetching && (
            <p className="text-sm text-muted-foreground">{t('music.enrichLoading')}</p>
          )}
          {alerts.data?.alerts.map((alert) => (
            <div key={alert.artist} className="px-2 py-1 text-sm">
              <Button
                variant="plain"
                size="none"
                type="button"
                className="font-medium underline-offset-2 hover:underline"
                onClick={() => openArtist(alert.artist)}
              >
                {alert.artist}
              </Button>
              {alert.unavailable ? (
                <span className="text-muted-foreground"> · {t('music.enrichUnavailable')}</span>
              ) : alert.releases.length === 0 ? (
                <span className="text-muted-foreground"> · {t('music.enrichNoNewReleases')}</span>
              ) : (
                alert.releases.map((release) => (
                  <p key={release.mbid} className="ps-3 text-sm">
                    {release.title}
                    <span className="text-muted-foreground">
                      {' '}
                      · {release.primaryType} · {release.firstReleaseDate}
                    </span>
                  </p>
                ))
              )}
            </div>
          ))}
        </section>
      )}

      {artist && page.isFetching && (
        <p className="text-sm text-muted-foreground">{t('music.enrichLoading')}</p>
      )}

      {data && (
        <div className="flex flex-col gap-4">
          <section className="flex gap-3">
            {data.imageUrl && (
              <img
                src={data.imageUrl}
                alt=""
                className="size-24 shrink-0 rounded-md object-cover"
              />
            )}
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold">
                {data.artist?.name ?? artist}
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() =>
                    toggleFollow(data.artist?.name ?? artist, data.artist?.mbid ?? null)
                  }
                  className="flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-normal hover:bg-muted"
                >
                  <Star className="size-3.5" />
                  {isFollowed(data.artist?.name ?? artist)
                    ? t('music.enrichFollowing')
                    : t('music.enrichFollow')}
                </Button>
              </h3>
              <p className="text-xs text-muted-foreground">
                {[
                  data.artist?.type,
                  data.artist?.country,
                  data.artist?.beginYear
                    ? `${data.artist.beginYear}${data.artist.endYear ? `–${data.artist.endYear}` : ''}`
                    : '',
                  ...(data.artist?.genres ?? []),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('music.enrichLibrarySummary', {
                  tracks: data.library.trackCount,
                  albums: data.library.albumCount,
                  plays: data.library.plays,
                })}
                {data.artist?.aliases.length
                  ? ` · ${t('music.enrichAlsoKnownAs', { names: data.artist.aliases.join(', ') })}`
                  : ''}
              </p>
              {data.bio && <p className="mt-1 text-sm">{data.bio}</p>}
              {(data.bioSource || data.source) && (
                <p className="mt-1 text-caption text-muted-foreground">
                  {[data.bioSource, data.imageSource, data.source].filter(Boolean).join(' · ')}
                </p>
              )}
              {!data.artist && (
                <p className="mt-1 text-sm text-muted-foreground">{t('music.enrichUnavailable')}</p>
              )}
            </div>
          </section>

          {data.completeness && (
            <section>
              <h4 className="mb-1 text-sm font-medium">
                {t('music.enrichCompleteness', {
                  owned: data.completeness.owned,
                  total: data.completeness.total,
                  percent: data.completeness.percent,
                })}
              </h4>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary"
                  style={{ width: `${data.completeness.percent}%` }}
                />
              </div>
              {data.completeness.missing.length > 0 && (
                <>
                  <p className="mb-1 mt-2 text-sm font-medium">{t('music.enrichMissing')}</p>
                  {data.completeness.missing.map((release) => (
                    <p key={release.mbid} className="px-2 py-0.5 text-sm">
                      {release.title}
                      <span className="text-muted-foreground">
                        {' '}
                        · {release.primaryType}
                        {release.year ? ` · ${release.year}` : ''}
                      </span>
                    </p>
                  ))}
                </>
              )}
            </section>
          )}

          {data.discography.length > 0 && (
            <section>
              <h4 className="mb-1 text-sm font-medium">{t('music.enrichDiscography')}</h4>
              {data.discography.map((release) => (
                <div key={release.mbid} className="flex items-center gap-2 px-2 py-0.5 text-sm">
                  {release.ownedAlbum ? (
                    <Check className="size-3.5 shrink-0 text-muted-foreground" />
                  ) : (
                    <span className="size-3.5 shrink-0" />
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {release.title}
                    <span className="text-muted-foreground">
                      {' '}
                      · {release.primaryType}
                      {release.year ? ` · ${release.year}` : ''}
                      {release.ownedAlbum && release.ownedAlbum !== release.title
                        ? ` · ${release.ownedAlbum}`
                        : ''}
                    </span>
                  </span>
                  {release.ownedAlbum && (
                    <Button
                      variant="plain"
                      size="none"
                      type="button"
                      className="flex shrink-0 items-center gap-1 text-xs underline"
                      onClick={() =>
                        setCreditsFor({
                          artist: data.artist?.name ?? artist,
                          album: release.ownedAlbum ?? release.title,
                        })
                      }
                    >
                      <BookOpen className="size-3.5" /> {t('music.enrichCredits')}
                    </Button>
                  )}
                </div>
              ))}
            </section>
          )}

          {creditsFor && (
            <section>
              <h4 className="mb-1 text-sm font-medium">
                {t('music.enrichCreditsFor', { album: creditsFor.album })}
              </h4>
              {credits.isFetching && (
                <p className="text-sm text-muted-foreground">{t('music.enrichLoading')}</p>
              )}
              {credits.data?.credits ? (
                <div className="px-2 text-sm">
                  <p>
                    {credits.data.credits.artistCredit} · {credits.data.credits.title}
                    {credits.data.credits.date ? ` · ${credits.data.credits.date}` : ''}
                    {credits.data.credits.country ? ` · ${credits.data.credits.country}` : ''}
                  </p>
                  {credits.data.credits.labels.map((label) => (
                    <p
                      key={`${label.name}|${label.catalogNumber}`}
                      className="text-muted-foreground"
                    >
                      {label.name}
                      {label.catalogNumber ? ` · ${label.catalogNumber}` : ''}
                    </p>
                  ))}
                  <p className="text-muted-foreground">
                    {[
                      credits.data.credits.packaging,
                      credits.data.credits.barcode
                        ? `${t('music.enrichBarcode')} ${credits.data.credits.barcode}`
                        : '',
                      credits.data.credits.trackCount
                        ? t('music.discoverTrackCount', {
                            count: credits.data.credits.trackCount,
                          })
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              ) : (
                credits.data && (
                  <p className="text-sm text-muted-foreground">{t('music.enrichUnavailable')}</p>
                )
              )}
              {(credits.data?.images.length ?? 0) > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {credits.data?.images.map((image) => (
                    <a
                      key={image.id}
                      href={image.imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block"
                    >
                      <img
                        src={image.thumbnailUrl}
                        alt={image.types.join(', ')}
                        className="size-20 rounded object-cover"
                      />
                      <span className="block max-w-20 truncate text-caption text-muted-foreground">
                        {image.types.join(', ') || image.comment}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}

          {data.topTracks.length > 0 && (
            <section>
              <h4 className="mb-1 text-sm font-medium">{t('music.enrichTopTracks')}</h4>
              {data.topTracks.map((entry) => (
                <Button
                  variant="row"
                  size="sm"
                  key={entry.track.id}
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted"
                  onClick={() => onPlaySet([entry.track.id], entry.track.title)}
                >
                  <Play className="size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">
                    {entry.track.title} <Badge kind={entry.badge} />
                    <span className="text-muted-foreground"> · {entry.track.album}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {t('music.enrichPopularity', { score: entry.score, plays: entry.plays })}
                  </span>
                </Button>
              ))}
            </section>
          )}

          {(data.related.length > 0 || data.similarLocal.length > 0) && (
            <section>
              <h4 className="mb-1 text-sm font-medium">{t('music.enrichRelated')}</h4>
              <div className="flex flex-wrap gap-1.5">
                {data.related.map((entry) => (
                  <Button
                    variant="ghost"
                    size="sm"
                    key={`${entry.mbid}|${entry.relation}`}
                    type="button"
                    onClick={() => openArtist(entry.name)}
                    className="rounded-full border px-2 py-0.5 text-xs hover:bg-muted"
                  >
                    {entry.name}
                    <span className="text-muted-foreground"> · {entry.relation}</span>
                  </Button>
                ))}
                {data.similarLocal.map((entry) => (
                  <Button
                    variant="ghost"
                    size="sm"
                    key={`local|${entry.artist}`}
                    type="button"
                    onClick={() => openArtist(entry.artist)}
                    className="rounded-full border px-2 py-0.5 text-xs hover:bg-muted"
                  >
                    {entry.artist}
                    <span className="text-muted-foreground">
                      {' '}
                      · {t('music.enrichSimilarLocal')}
                    </span>
                  </Button>
                ))}
              </div>
            </section>
          )}

          {data.variants.length > 0 && (
            <section>
              <h4 className="mb-1 text-sm font-medium">{t('music.enrichVariants')}</h4>
              {data.variants.map((group) => (
                <p key={group.baseTitle} className="px-2 py-0.5 text-sm">
                  {group.displayTitle}
                  <span className="text-muted-foreground">
                    {' → '}
                    {group.variants
                      .map((variant) => `${variant.album} (${variant.trackCount})`)
                      .join(' · ')}
                  </span>
                </p>
              ))}
            </section>
          )}
        </div>
      )}

      {!artist && overview.data && (
        <div className="flex flex-col gap-4">
          {overview.data.libraryTracks === 0 && (
            <p className="text-sm text-muted-foreground">{t('music.enrichEmpty')}</p>
          )}
          <p className="text-sm text-muted-foreground">
            {t('music.enrichExplicitCounts', {
              explicit: overview.data.explicit.explicit,
              clean: overview.data.explicit.clean,
            })}
          </p>
          {overview.data.popular.length > 0 && (
            <section>
              <h4 className="mb-1 text-sm font-medium">{t('music.enrichPopular')}</h4>
              {overview.data.popular.map((entry) => (
                <Button
                  variant="row"
                  size="sm"
                  key={entry.track.id}
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted"
                  onClick={() => onPlaySet([entry.track.id], entry.track.title)}
                >
                  <Play className="size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">
                    {entry.track.title} <Badge kind={entry.badge} />
                    <span className="text-muted-foreground"> · {entry.track.artist}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {t('music.enrichPopularity', { score: entry.score, plays: entry.plays })}
                  </span>
                </Button>
              ))}
            </section>
          )}
          {overview.data.variantGroups.length > 0 && (
            <section>
              <h4 className="mb-1 text-sm font-medium">{t('music.enrichVariants')}</h4>
              {overview.data.variantGroups.map((group) => (
                <p key={`${group.artist}|${group.baseTitle}`} className="px-2 py-0.5 text-sm">
                  {group.artist} — {group.displayTitle}
                  <span className="text-muted-foreground">
                    {' → '}
                    {group.variants
                      .map((variant) => `${variant.album} (${variant.trackCount})`)
                      .join(' · ')}
                  </span>
                </p>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
