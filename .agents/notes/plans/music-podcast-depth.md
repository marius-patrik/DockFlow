# Music podcast & audiobook depth (slice 41)

Contract for the Podcasts & audiobooks section of
`.agents/notes/requirements/music.md`. Existing foundations stay: subscribe by
RSS/Atom or Apple directory, episode sync, resume/played state,
bookmarks, OPML, captions fetch (slice 9 + accessibility).

## Engine — `packages/client/src/lib/music-podcast-depth.ts` (pure)

- `parsePodcastChapters(input)`: Podcasting 2.0 chapters JSON
  (`{version, chapters:[{startTime,title,img,url,toc,endTime}]}`),
  junk-tolerant, sorted, end times inferred from the next chapter,
  `toc:false` chapters kept but marked hidden.
- `chapterAt(chapters, positionSec)`: active chapter + progress.
- `parseTranscript(text)`: SRT, WebVTT and Podcasting 2.0 JSON
  (`segments` with `startTime`/`endTime`/`body`/`speaker`)
  auto-detected; cues sorted, speakers kept, junk tolerated.
- `searchTranscript(cues, query)`: diacritics-folded substring
  search returning cue index, seek seconds and a context snippet
  (click-to-seek contract).
- `retentionPlan(episodes, rules)`: keep-latest-N, keep-days,
  keep-unplayed, keep-bookmarked rules over downloaded episodes;
  every episode gets keep/delete with a named reason; played +
  old + beyond-N is the only delete path.
- `autoDownloadPlan(episodes, rules)`: enabled, max-new cap,
  unplayed-only, oldest-first/newest-first order; returns the
  download list with reasons, never already-downloaded.
- `episodeQueuePlan(episodes, options)`: queue order
  (oldest/newest, unplayed first), in-progress episode first when
  resuming, total remaining seconds at a playback speed.
- `speechPlaybackPlan(options)`: speed (0.5–3×), silence trimming
  (threshold + max silence), voice boost (compressor + presence
  EQ parameters for the WebAudio graph, stated as parameters the
  player applies — not a fake render).
- `audiobookPlan(input)`: M4B-style chapter list (ffprobe chapter
  shape or plain), bookmark validation, progress percent,
  remaining time at speed, current chapter.

## Server — `packages/server/src/music-podcast-depth.ts` (auto-MCP)

- `music.podcastChapters`, `music.podcastTranscript`,
  `music.transcriptSearch`, `music.podcastRetention`,
  `music.podcastAutoDownload`, `music.episodeQueue`,
  `music.speechPlan`, `music.audiobookPlan`.

No schema change, no new dependency. Live auto-download transport
and retention deletion run through the existing offline/download
paths; this slice is the checked decision layer + panel surface,
stated honestly in parity annotations.
