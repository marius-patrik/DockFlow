# Music slice 31 — Queue context & timing

Contract for `.agents/notes/parity/music.md` § Queue remaining boxes except
shell-level playback (separate engine slice).

## Model

- `MusicQueueItem.origin?: 'context' | 'queued' | 'autoplay'` — optional
  for backward compatibility with persisted queues (absent = context).
  Persisted through `music.setQueue` zod (enum, optional); no schema
  change (items are JSON).
- Playing an album/playlist/artist/radio/library set marks every item
  `context` and stores the human `contextLabel` (existing field).
- Manual Play-next / Add-to-queue marks items `queued`. Autoplay-similar
  appends mark `autoplay`.

## Context-aware next (Spotify semantics)

- The manual queue is one contiguous block after the current item.
  Play-next and Add-to-queue both append to the end of that block
  (FIFO), never inside the remaining context and never LIFO.
- When the queued block drains, playback resumes the context at the
  item that followed the block — no context item is skipped or repeated
  by enqueueing.
- Shuffle/repeat keep existing semantics over the whole list.

## Timing

- `queueTiming(state, positionMs, nowMs)` pure engine: total duration,
  remaining duration (current remainder + upcoming), remaining count,
  unknown-duration count, and projected end time. End time is `null`
  when repeat is on (queue does not end) or nothing is queued; unknown
  durations make the projection a lower bound and are stated in UI.
- Queue view header: context label, count, total, remaining, ends-at
  (locale time), unknown-duration note; per-item origin badge
  (Queued / Autoplay / from-context) and a resume line when queued
  items sit ahead of remaining context.

## Verification

Unit tests for insertion order, context resume, timing incl. repeat /
unknown / position clamping; i18n parity EN/CS/SK; Biome; bun-build.
