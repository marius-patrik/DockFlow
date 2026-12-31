import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { formatAbsoluteDateTime } from '@dockflow/lib/date-time/format-absolute-date-time';
import type {
  MusicListeningStats,
  MusicRankedName,
  MusicStatsPeriod,
} from '@dockflow/plugin-music/functions/music-stats';
import { MUSIC_STATS_PERIODS } from '@dockflow/plugin-music/functions/music-stats';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';

export interface MusicStatsData {
  trackCount: number;
  albumCount: number;
  artistCount: number;
  favouriteCount: number;
  totalDurationMs: number;
  totalSizeBytes: number;
  totalPlays: number;
  byResidency: Record<string, number>;
  byGenre: Record<string, number>;
  ratedCount: number;
  averageRating: number;
  listening: MusicListeningStats;
  mostPlayed: Array<{
    track: { id: number; title: string; artist: string };
    plays: number;
  }>;
}

export interface MusicHistoryRow {
  id: number;
  title: string;
  artist: string;
  album: string;
  playedAt: string | Date;
}

interface Props {
  data: MusicStatsData | undefined;
  loading: boolean;
  period: MusicStatsPeriod;
  onPeriod: (period: MusicStatsPeriod) => void;
  history: MusicHistoryRow[];
  historyQuery: string;
  onHistoryQuery: (query: string) => void;
  onExportLibrary: (format: 'm3u8' | 'csv' | 'json') => void;
  onExportHistory: (format: 'csv' | 'json') => void;
  onDeleteHistory: (scope: 'all' | 'before30d') => void;
  privateMode: boolean;
  onPrivateMode: (enabled: boolean) => void;
}

function RankedList({ title, rows }: { title: string; rows: MusicRankedName[] }) {
  if (!rows.length) return null;
  const max = rows[0]?.plays || 1;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-sm font-medium">{title}</p>
      {rows.slice(0, 10).map((row) => (
        <div key={`${row.name}-${row.detail}`} className="mb-1">
          <p className="truncate text-sm">
            {row.name}
            {row.detail ? <span className="text-muted-foreground"> — {row.detail}</span> : null}{' '}
            <span className="text-muted-foreground">({row.plays})</span>
          </p>
          <div className="h-1 rounded bg-muted">
            <div
              className="h-1 rounded bg-primary"
              style={{ width: `${Math.max(4, (row.plays / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MusicStatsView(props: Props) {
  const { t } = useTranslation();
  const [confirmClear, setConfirmClear] = useState(false);
  const data = props.data;
  const listening = data?.listening;
  const heatMax = listening ? Math.max(1, ...listening.heatmap.flat()) : 1;
  return (
    <section className="mb-4 rounded-lg border p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="text-sm font-medium">{t('music.stats')}</p>
        <ChoiceSelect
          aria-label={t('music.statsPeriod')}
          value={props.period}
          onValueChange={(event) => props.onPeriod(event as MusicStatsPeriod)}
          className="rounded-md border bg-background px-2 py-1 text-sm"
        >
          {MUSIC_STATS_PERIODS.map((period) => (
            <option key={period} value={period}>
              {t(`music.period_${period}`)}
            </option>
          ))}
        </ChoiceSelect>
        <label className="ms-auto flex items-center gap-2 text-sm">
          <Checkbox
            checked={props.privateMode}
            onCheckedChange={(event) => props.onPrivateMode(event)}
          />
          {t('music.privateMode')}
        </label>
      </div>
      {props.privateMode && (
        <p className="mb-2 text-xs text-muted-foreground">{t('music.privateModeHint')}</p>
      )}
      {props.loading && <p className="text-sm text-muted-foreground">…</p>}
      {data && listening && (
        <>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div>
              {data.trackCount} {t('music.songs')}
            </div>
            <div>
              {data.albumCount} {t('music.albums')}
            </div>
            <div>
              {data.artistCount} {t('music.artists')}
            </div>
            <div>
              {data.favouriteCount} {t('music.favourites')}
            </div>
            <div>{Math.round(data.totalDurationMs / 3_600_000)} h</div>
            <div>{(data.totalSizeBytes / 1_000_000).toFixed(1)} MB</div>
            <div>
              {listening.totalPlays} {t('music.plays')}
            </div>
            <div>
              {(listening.listeningMs / 3_600_000).toFixed(1)} h {t('music.listened')}
            </div>
            <div>
              {listening.uniqueTracks} {t('music.uniqueTracks')}
            </div>
            <div>
              {t('music.currentStreak')}: {listening.currentStreakDays}
            </div>
            <div>
              {t('music.longestStreak')}: {listening.longestStreakDays}
            </div>
            <div>
              {t('music.activeDays')}: {listening.activeDays}
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            {Object.entries(data.byResidency)
              .map(([key, value]) => `${key}: ${value}`)
              .join(' · ')}
            {' · '}
            {Object.entries(data.byGenre)
              .map(([genre, count]) => `${genre}: ${count}`)
              .join(' · ')}
            {data.ratedCount > 0
              ? ` · ★ ${data.averageRating.toFixed(1)} (${data.ratedCount})`
              : ''}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('music.tasteProfile')}
            {listening.taste.topGenre
              ? `: ${listening.taste.topGenre} (${Math.round(listening.taste.topGenreShare * 100)}%)`
              : ''}
            {listening.taste.averageBpm ? ` · ${listening.taste.averageBpm} BPM` : ''}
            {listening.taste.averageYear ? ` · ${listening.taste.averageYear}` : ''}
            {` · ${Math.round(listening.taste.repeatShare * 100)}% ${t('music.repeats')}`}
            {` · ${Math.round(listening.taste.favouriteShare * 100)}% ${t('music.favourites')}`}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {listening.milestones
              .filter((milestone) => milestone.reached)
              .map((milestone) => `${milestone.plays} ${t('music.plays')}`)
              .join(' · ')}
          </p>

          <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <RankedList title={t('music.topTracks')} rows={listening.topTracks} />
            <RankedList title={t('music.topArtists')} rows={listening.topArtists} />
            <RankedList title={t('music.topAlbums')} rows={listening.topAlbums} />
            <RankedList title={t('music.topGenres')} rows={listening.topGenres} />
          </div>

          <p className="mb-1 mt-4 text-sm font-medium">{t('music.listeningClock')}</p>
          <div className="overflow-x-auto">
            <div className="grid min-w-(--layout-music-stats-min-width) grid-cols-[2rem_repeat(24,minmax(0,1fr))] gap-0.5">
              <span />
              {Array.from({ length: 24 }, (_, hour) => hour).map((hour) => (
                <span key={`hour-${hour}`} className="text-center text-mini text-muted-foreground">
                  {hour % 3 === 0 ? hour : ''}
                </span>
              ))}
              {listening.heatmap
                .map((row, weekday) => ({ row, weekday }))
                .map(({ row, weekday }) => (
                  <Fragment key={`weekday-${weekday}`}>
                    <span className="text-xs text-muted-foreground">
                      {t(`music.weekday_${weekday}`)}
                    </span>
                    {row
                      .map((count, hour) => ({ count, hour }))
                      .map(({ count, hour }) => (
                        <span
                          key={`${weekday}-${hour}`}
                          role="img"
                          aria-label={`${t(`music.weekday_${weekday}`)} ${hour}:00 — ${count}`}
                          className="aspect-square rounded-sm bg-primary"
                          style={{ opacity: count === 0 ? 0.08 : 0.25 + 0.75 * (count / heatMax) }}
                        />
                      ))}
                  </Fragment>
                ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">{t('music.history')}</p>
            <Input
              value={props.historyQuery}
              onChange={(event) => props.onHistoryQuery(event.target.value)}
              placeholder={t('music.searchHistory')}
              aria-label={t('music.searchHistory')}
              className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
            />
            {(['csv', 'json'] as const).map((format) => (
              <Button
                variant="outline"
                size="sm"
                key={format}
                type="button"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
                onClick={() => props.onExportHistory(format)}
              >
                {t('music.exportHistory')} .{format}
              </Button>
            ))}
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
              onClick={() => props.onDeleteHistory('before30d')}
            >
              {t('music.deleteOlder30d')}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              type="button"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm text-destructive"
              onClick={() => {
                if (confirmClear) {
                  props.onDeleteHistory('all');
                  setConfirmClear(false);
                } else setConfirmClear(true);
              }}
            >
              {confirmClear ? t('music.confirmClearHistory') : t('music.clearHistory')}
            </Button>
          </div>
          <div className="mt-2 max-h-72 overflow-y-auto">
            {props.history.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('music.noHistory')}</p>
            )}
            {props.history.map((entry) => (
              <p key={entry.id} className="truncate text-sm">
                <span className="text-muted-foreground">
                  {formatAbsoluteDateTime(
                    entry.playedAt,
                    getAccountLocale().locale,
                    getAccountLocale().timeZone,
                  )}
                </span>{' '}
                {entry.artist ? `${entry.artist} — ` : ''}
                {entry.title}
                {entry.album ? (
                  <span className="text-muted-foreground"> · {entry.album}</span>
                ) : null}
              </p>
            ))}
          </div>

          <div className="mt-3 flex gap-2">
            {(['m3u8', 'csv', 'json'] as const).map((format) => (
              <Button
                variant="outline"
                size="sm"
                key={format}
                type="button"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
                onClick={() => props.onExportLibrary(format)}
              >
                {t('music.exportLibrary')} .{format}
              </Button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
