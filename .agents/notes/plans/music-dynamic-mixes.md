# Music dynamic mixes (slice 38)

Contract for closing the Smart playlists & rules dynamic-mix boxes in
`.agents/notes/requirements/music.md`. No new dependencies, no profile special cases.

## Engine (`packages/client/src/lib/music-dynamic-mixes.ts`, pure)

Input: library tracks enriched with `plays`/`lastPlayedAt`, play
history snapshots (`trackId`, `playedAt`), and options
`{ now, limit, seed, followedArtists, blendArtists, externalCandidates }`.
Every mix is deterministic for a given input + seed: daily mixes seed
from the calendar day, weekly/discover/release-radar from the ISO
week, so a mix is stable within its period and rotates after it.
Artist-repeat spacing keeps one artist from dominating a mix.

Mix kinds (`DYNAMIC_MIX_KINDS`):

- `daily` — generated from recent listening: affinity (artist/genre
  plays in the last 30 days) + favourite/rating, day-seeded rotation.
- `weekly` — same affinity over 90 days, week-seeded, deeper cuts
  (lower-play tracks weighted up).
- `onRepeat` — heaviest rotation of the last 14 days.
- `repeatRewind` — heavy in a past window (30–180 days ago), quiet
  recently.
- `discover` — unplayed / rarely played library tracks similar to
  top artists/genres, plus supplied free-source candidates ranked by
  the same affinity (candidates carry `external` refs, not track ids).
- `releaseRadar` — recent library additions and supplied candidates
  from followed artists, newest first.
- `blend` — two taste profiles merged fairly: own affinity profile
  and a supplied second profile (artist weights), alternating picks
  so neither side dominates; shared artists first.
- `timeCapsule` — a decade (option, default the decade most played)
  ordered as a capsule: top tracks of that decade, year spread.
- `mood` — focus / workout / chill from audio features
  (bpm/energy/danceability/valence) with plain fallbacks when
  analysis is missing (genre hints), each pick explained.
- `smartShuffle` — seed track/artist/genre similarity ordering with
  artist spacing (a shuffled queue that still flows).

Each generated mix: `{ kind, title, subtitle, seed, generatedFor,
trackIds, external, reasons: {trackId -> plain reason}, stats }`.
`dynamicMixCatalogue` describes every kind for MCP/panel.
`tasteProfile(tracks, history)` exposes artist/genre weights so a
second account's profile can be supplied to `blend` without sharing
raw history.

## Server (`packages/server/src/music-dynamic-mixes.ts`, auto-MCP)

- `dynamicMixCatalogue` — kind catalogue + mood/decade options.
- `dynamicMixes` — all mixes for the caller from their library +
  history; input: optional `seed`, `limit`, `followedArtists`,
  `blendArtists` (second taste profile), `mood`, `decade`,
  `seedTrackId`, `externalCandidates` (free-source/catalogue hits).
- `dynamicMix` — one kind, same inputs.
- `tasteProfile` — caller's artist/genre weights (shareable for blend).
- `saveDynamicMix` — persist a generated mix as a manual playlist
  (owned track ids only, folder `Mixes`, description records kind +
  seed + period), returns the playlist row.

## Panel

New **Mixes** sidebar section (customisable like every section):
mix cards with title/subtitle/track list + reasons, play, save as
playlist, mood + decade pickers, seed track picker, blend artist
input (comma-separated second taste), followed artists read from the
existing follow list for release radar. EN/CS/SK.

## Honest partials

- Discover/release-radar external candidates are ranked when supplied
  (panel passes followed-artist releases); no new external fetch is
  invented here — MusicBrainz/free-source surfaces already exist.
- Blend's second profile is supplied as artist weights (own profile
  via `tasteProfile`); no cross-account history is read silently.
- Mood uses analysed audio features when present and states the
  genre fallback per pick when they are not.
