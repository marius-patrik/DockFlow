# Music dynamic mixes (slice 38) <!-- req:music-dynamic-mixes-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-dynamic-mixes-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Smart playlists & rules (measured 15/15
checked at conversion) and §Recommendations & stats (measured
8/, . No new dependencies, no profile special
cases.

## Engine <!-- req:music-dynamic-mixes-0003 -->

Pure engine . Input: <!-- req:music-dynamic-mixes-0004 -->
library tracks enriched with `plays`/`lastPlayedAt`, play history
snapshots (`trackId`, `playedAt`), and options `{ now, limit, seed,
followedArtists, blendArtists, externalCandidates }`. Every mix is
deterministic for a given input + seed: daily mixes seed from the
calendar day, weekly/discover/release-radar from the ISO week, so a
mix is stable within its period and rotates after it. Artist-repeat
spacing keeps one artist from dominating a mix.

Mix kinds (`DYNAMIC_MIX_KINDS`): <!-- req:music-dynamic-mixes-0005 -->

- `daily` — generated from recent listening: affinity (artist/genre <!-- req:music-dynamic-mixes-0006 -->
  plays in the last 30 days) + favourite/rating, day-seeded
  rotation.
- `weekly` — same affinity over 90 days, week-seeded, deeper cuts <!-- req:music-dynamic-mixes-0007 -->
  (lower-play tracks weighted up).
- `onRepeat` — heaviest rotation of the last 14 days. <!-- req:music-dynamic-mixes-0008 -->
- `repeatRewind` — heavy in a past window (30–180 days ago), quiet <!-- req:music-dynamic-mixes-0009 -->
  recently.
- `discover` — unplayed / rarely played library tracks similar to <!-- req:music-dynamic-mixes-0010 -->
  top artists/genres, plus supplied free-source candidates ranked by
  the same affinity (candidates carry `external` refs, not track
  ids).
- `releaseRadar` — recent library additions and supplied candidates <!-- req:music-dynamic-mixes-0011 -->
  from followed artists, newest first.
- `blend` — two taste profiles merged fairly: own affinity profile <!-- req:music-dynamic-mixes-0012 -->
  and a supplied second profile (artist weights), alternating picks
  so neither side dominates; shared artists first.
- `timeCapsule` — a decade (option, default the decade most played) <!-- req:music-dynamic-mixes-0013 -->
  ordered as a capsule: top tracks of that decade, year spread.
- `mood` — focus / workout / chill from audio features <!-- req:music-dynamic-mixes-0014 -->
  (bpm/energy/danceability/valence) with plain fallbacks when
  analysis is missing (genre hints), each pick explained.
- `smartShuffle` — seed track/artist/genre similarity ordering with <!-- req:music-dynamic-mixes-0015 -->
  artist spacing (a shuffled queue that still flows).

Each generated mix: `{ kind, title, subtitle, seed, generatedFor, <!-- req:music-dynamic-mixes-0016 -->
trackIds, external, reasons: {trackId -> plain reason}, stats }`.
`dynamicMixCatalogue` describes every kind for MCP/panel.
`tasteProfile(tracks, history)` exposes artist/genre weights so a
second account's profile can be supplied to `blend` without sharing
raw history.

## Server <!-- req:music-dynamic-mixes-0017 -->

`packages/server/src/music-dynamic-mixes.ts` (auto-MCP): <!-- req:music-dynamic-mixes-0018 -->

- `music.dynamicMixCatalogue` — kind catalogue + mood/decade <!-- req:music-dynamic-mixes-0019 -->
  options.
- `music.dynamicMixes` — all mixes for the caller from their library <!-- req:music-dynamic-mixes-0020 -->
  + history; input: optional `seed`, `limit`, `followedArtists`, <!-- req:music-dynamic-mixes-0021 -->
  `blendArtists` (second taste profile), `mood`, `decade`, <!-- req:music-dynamic-mixes-0022 -->
  `seedTrackId`, `externalCandidates` (free-source/catalogue hits).
- `music.dynamicMix` — one kind, same inputs. <!-- req:music-dynamic-mixes-0023 -->
- `music.tasteProfile` — caller's artist/genre weights (shareable <!-- req:music-dynamic-mixes-0024 -->
  for blend).
- `music.saveDynamicMix` — persist a generated mix as a manual <!-- req:music-dynamic-mixes-0025 -->
  playlist (owned track ids only, folder `Mixes`, description
  records kind + seed + period), returns the playlist row.

## Panel <!-- req:music-dynamic-mixes-0026 -->

**Mixes** sidebar section (customisable like every section): mix <!-- req:music-dynamic-mixes-0027 -->
cards with title/subtitle/track list + reasons, play, save as
playlist, mood + decade pickers, seed track picker, blend artist
input (comma-separated second taste), followed artists read from the
existing follow list for release radar. EN/CS/SK strings.

## Honest limits <!-- req:music-dynamic-mixes-0028 -->

Discover/release-radar external candidates are ranked when supplied; <!-- req:music-dynamic-mixes-0029 -->
no external fetch is invented here. Blend's second profile is
supplied as artist weights; no cross-account history is read
silently. Mood states the genre fallback per pick when analysed
audio features are absent.

## Preserved contract detail (former plan: music-dynamic-mixes.md; disposition: preserved) <!-- req:music-dynamic-mixes-0030 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-dynamic-mixes-0031 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for closing the Smart playlists & rules dynamic-mix boxes in <!-- req:music-dynamic-mixes-0032 -->
`.agents/requirements/music.md`. No new dependencies, no profile special cases.

### Engine (`plugins/music/functions/music-dynamic-mixes.ts`, pure) <!-- req:music-dynamic-mixes-0033 -->

Input: library tracks enriched with `plays`/`lastPlayedAt`, play <!-- req:music-dynamic-mixes-0034 -->
history snapshots (`trackId`, `playedAt`), and options
`{ now, limit, seed, followedArtists, blendArtists, externalCandidates }`.
Every mix is deterministic for a given input + seed: daily mixes seed
from the calendar day, weekly/discover/release-radar from the ISO
week, so a mix is stable within its period and rotates after it.
Artist-repeat spacing keeps one artist from dominating a mix.

  plays in the last 30 days) + favourite/rating, day-seeded rotation. <!-- req:music-dynamic-mixes-0035 -->

  the same affinity (candidates carry `external` refs, not track ids). <!-- req:music-dynamic-mixes-0036 -->

### Server (`packages/server/src/music-dynamic-mixes.ts`, auto-MCP) <!-- req:music-dynamic-mixes-0037 -->

- `dynamicMixCatalogue` — kind catalogue + mood/decade options. <!-- req:music-dynamic-mixes-0038 -->
- `dynamicMixes` — all mixes for the caller from their library + <!-- req:music-dynamic-mixes-0039 -->

- `dynamicMix` — one kind, same inputs. <!-- req:music-dynamic-mixes-0040 -->
- `tasteProfile` — caller's artist/genre weights (shareable for blend). <!-- req:music-dynamic-mixes-0041 -->
- `saveDynamicMix` — persist a generated mix as a manual playlist <!-- req:music-dynamic-mixes-0042 -->
  (owned track ids only, folder `Mixes`, description records kind +
  seed + period), returns the playlist row.

New **Mixes** sidebar section (customisable like every section): <!-- req:music-dynamic-mixes-0043 -->
mix cards with title/subtitle/track list + reasons, play, save as

existing follow list for release radar. EN/CS/SK. <!-- req:music-dynamic-mixes-0044 -->

- Discover/release-radar external candidates are ranked when supplied <!-- req:music-dynamic-mixes-0045 -->
  (panel passes followed-artist releases); no new external fetch is
  invented here — MusicBrainz/free-source surfaces already exist.
- Blend's second profile is supplied as artist weights (own profile <!-- req:music-dynamic-mixes-0046 -->
  via `tasteProfile`); no cross-account history is read silently.
- Mood uses analysed audio features when present and states the <!-- req:music-dynamic-mixes-0047 -->
  genre fallback per pick when they are not.
