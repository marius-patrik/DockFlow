import { musicStatsPeriodStart } from '@dockflow/client/lib/music-stats-period-start';
import type { MusicStatsPeriod } from '@dockflow/plugin-music/functions/music-stats';
import { and, eq, gte, lt, lte, or, type SQL, sql } from 'drizzle-orm';
import { musicHistory } from './db/schema';

/**
 * Diacritic pairs folded on both sides of the history search, so
 * `dvorak` finds `Dvořák` in SQL the way the in-memory
 * `filterMusicHistory` fold did — `translate()` keeps this free of
 * an `unaccent` extension dependency on the serving host.
 */
const FOLD_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['áäàâãåāăąǎȁȃạảấầẩẫậắằẳẵặ', 'a'],
  ['çćĉċč', 'c'],
  ['ďđð', 'd'],
  ['éěèêëēĕėęȅȇẹẻẽếềểễệ', 'e'],
  ['ĝğġģ', 'g'],
  ['ĥħ', 'h'],
  ['íìîïĩīĭįıǐȉȋịỉ', 'i'],
  ['ĵ', 'j'],
  ['ķ', 'k'],
  ['ĺļľŀł', 'l'],
  ['ñńņňŉ', 'n'],
  ['óôöòõøōŏőǒȍȏọỏốồổỗộớờởỡợơ', 'o'],
  ['ŕŗř', 'r'],
  ['śŝşšș', 's'],
  ['ţťŧț', 't'],
  ['úůùûüũūŭűųǔȕȗụủứừửữựư', 'u'],
  ['ýÿŷ', 'y'],
  ['źżž', 'z'],
  ['æ', 'a'],
  ['œ', 'o'],
  ['ß', 's'],
  ['þ', 't'],
];

/**
 * SQL filter for one `music.history` keyset page (database.md
 * §22): owner scope, period window, every query word matching the
 * folded title/artist/album/context haystack, and the
 * `(played_at, id)` tuple strictly after the cursor — all in SQL
 * before `LIMIT limit + 1`, so a page never materialises the
 * whole history and older plays stay reachable past any cap.
 */
export function musicHistoryWhere(options: {
  userId: string;
  query: string;
  period: MusicStatsPeriod;
  now: number;
  cursor: { playedAt: Date; id: number } | null;
}): SQL | undefined {
  const { userId, query, period, now, cursor } = options;
  const start = musicStatsPeriodStart(period, now);
  const words = query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const foldFrom = FOLD_PAIRS.map(([from]) => from).join('');
  const foldTo = FOLD_PAIRS.map(([from, to]) => to.repeat(from.length)).join('');
  const haystack = sql`translate(lower(concat_ws(' ', ${musicHistory.title}, ${musicHistory.artist}, ${musicHistory.album}, ${musicHistory.contextLabel})), ${foldFrom}, ${foldTo})`;
  return and(
    eq(musicHistory.userId, userId),
    start != null ? gte(musicHistory.playedAt, new Date(start)) : undefined,
    start != null ? lte(musicHistory.playedAt, new Date(now + 86_400_000)) : undefined,
    ...words.map(
      (word) => sql`${haystack} like ${`%${word.replace(/[%_\\]/g, '\\$&')}%`} escape '\\'`,
    ),
    cursor
      ? or(
          lt(musicHistory.playedAt, cursor.playedAt),
          and(eq(musicHistory.playedAt, cursor.playedAt), lt(musicHistory.id, cursor.id)),
        )
      : undefined,
  );
}
