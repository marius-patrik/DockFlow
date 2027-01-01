# Music podcast & audiobook depth (slice 41) <!-- req:music-podcast-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-podcast-depth-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Podcasts & audiobooks (measured 10/
 at conversion). Foundations: subscribe by RSS/Atom or Apple
directory, episode sync, resume/played state, bookmarks, OPML,
captions fetch.

## Engine <!-- req:music-podcast-depth-0003 -->

Pure engine `packages/client/src/lib/music-podcast-depth.ts`: <!-- req:music-podcast-depth-0004 -->

- `parsePodcastChapters(input)`: Podcasting 2.0 chapters JSON <!-- req:music-podcast-depth-0005 -->
  (`{version, chapters:[{startTime,title,img,url,toc,endTime}]}`),
  junk-tolerant, sorted, end times inferred from the next chapter,
  `toc:false` chapters kept but marked hidden.
- `chapterAt(chapters, positionSec)`: active chapter + progress. <!-- req:music-podcast-depth-0006 -->
- `parseTranscript(text)`: SRT, WebVTT and Podcasting 2.0 JSON <!-- req:music-podcast-depth-0007 -->
  (`segments` with `startTime`/`endTime`/`body`/`speaker`)
  auto-detected; cues sorted, speakers kept, junk tolerated.
- `searchTranscript(cues, query)`: diacritics-folded substring <!-- req:music-podcast-depth-0008 -->
  search returning cue index, seek seconds and a context snippet
  (click-to-seek contract).
- `retentionPlan(episodes, rules)`: keep-latest-N, keep-days, <!-- req:music-podcast-depth-0009 -->
  keep-unplayed, keep-bookmarked rules over downloaded episodes;
  every episode gets keep/delete with a named reason; played + old +
  beyond-N is the only delete path.
- `autoDownloadPlan(episodes, rules)`: enabled, max-new cap, <!-- req:music-podcast-depth-0010 -->
  unplayed-only, oldest-first/newest-first order; returns the
  download list with reasons, never already-downloaded.
- `episodeQueuePlan(episodes, options)`: queue order (oldest/ <!-- req:music-podcast-depth-0011 -->
  newest, unplayed first), in-progress episode first when resuming,
  total remaining seconds at a playback speed.
- `speechPlaybackPlan(options)`: speed (0.5–3×), silence trimming <!-- req:music-podcast-depth-0012 -->
  (threshold + max silence), voice boost (compressor + presence EQ
  parameters for the WebAudio graph, stated as parameters the player
  applies — not a fake render).
- `audiobookPlan(input)`: M4B-style chapter list (ffprobe chapter <!-- req:music-podcast-depth-0013 -->
  shape or plain), bookmark validation, progress percent, remaining
  time at speed, current chapter.

## Server <!-- req:music-podcast-depth-0014 -->

`packages/server/src/music-podcast-depth.ts` (auto-MCP): <!-- req:music-podcast-depth-0015 -->
`music.podcastChapters`, `music.podcastTranscript`,
`music.transcriptSearch`, `music.podcastRetention`,
`music.podcastAutoDownload`, `music.episodeQueue`,
`music.speechPlan`, `music.audiobookPlan`.

No schema change, no new dependency. <!-- req:music-podcast-depth-0016 -->

## Honest limits <!-- req:music-podcast-depth-0017 -->

This is the checked decision layer + panel surface: retention and <!-- req:music-podcast-depth-0018 -->
auto-download return plans with named reasons, and speech playback
returns graph parameters; execution runs through the existing
offline/download and player paths, stated as such rather than
claimed as a separate transport.

## Preserved contract detail (former plan: music-podcast-depth.md; disposition: preserved) <!-- req:music-podcast-depth-0019 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-podcast-depth-0020 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for the Podcasts & audiobooks section of <!-- req:music-podcast-depth-0021 -->
`.agents/requirements/music.md`. Existing foundations stay: subscribe by
RSS/Atom or Apple directory, episode sync, resume/played state,
bookmarks, OPML, captions fetch (slice 9 + accessibility).

### Engine — `plugins/music/functions/music-podcast-depth.ts` (pure) <!-- req:music-podcast-depth-0022 -->

  every episode gets keep/delete with a named reason; played + <!-- req:music-podcast-depth-0023 -->
  old + beyond-N is the only delete path.

- `episodeQueuePlan(episodes, options)`: queue order <!-- req:music-podcast-depth-0024 -->
  (oldest/newest, unplayed first), in-progress episode first when
  resuming, total remaining seconds at a playback speed.

  (threshold + max silence), voice boost (compressor + presence
  EQ parameters for the WebAudio graph, stated as parameters the
  player applies — not a fake render).

  shape or plain), bookmark validation, progress percent,
  remaining time at speed, current chapter.

### Server — `packages/server/src/music-podcast-depth.ts` (auto-MCP) <!-- req:music-podcast-depth-0025 -->

No schema change, no new dependency. Live auto-download transport <!-- req:music-podcast-depth-0026 -->
and retention deletion run through the existing offline/download
paths; this slice is the checked decision layer + panel surface,
stated honestly in parity annotations.
