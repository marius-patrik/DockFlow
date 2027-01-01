# Music lyrics depth (slice 40) <!-- req:music-lyrics-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-lyrics-depth-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Lyrics (measured 13/, at
conversion). Foundations: LRCLIB synced/plain fetch with manual
search override, line highlighting/auto-scroll, click-to-seek and
per-track offset in Now Playing (`parseSyncedLyrics` /
`activeLyricIndex` in `packages/client/src/lib/music-library.ts`),
embedded-lyrics metadata field
([music-metadata-depth.md](music-metadata-depth.md)).

## Engine <!-- req:music-lyrics-depth-0003 -->

Pure engine `packages/client/src/lib/music-lyrics-depth.ts`: <!-- req:music-lyrics-depth-0004 -->

- `parseEnhancedLyrics(text)`: LRC + A2 enhanced word tags <!-- req:music-lyrics-depth-0005 -->
  (`<mm:ss.xx>`), metadata tags (`ti/ar/al/by/offset/length`),
  `[offset:]` applied to every stamp, multi-stamp lines expanded,
  plain-text fallback lines, junk tolerated. Returns metadata, timed
  lines with per-word timings, plain lines, `synced` / `wordSynced`
  flags.
- `karaokeProgress(line, positionMs)`: active word index and <!-- req:music-lyrics-depth-0006 -->
  within-word fraction for word-by-word highlighting; honest
  line-level fallback when a line has no word timings.
- `extractEmbeddedLyrics(tags)`: USLT / SYLT / LYRICS / <!-- req:music-lyrics-depth-0007 -->
  UNSYNCEDLYRICS / `©lyr` tag shapes (string or `{text}` /
  language-prefixed), synced detection, source field named.
- `sidecarLyricsName(trackFileName)` + `parseSidecarLyrics(name, <!-- req:music-lyrics-depth-0008 -->
  content)`: `.lrc` sidecar naming (same basename, `.lrc.txt`
  rejected), content parsed through the enhanced parser.
- `alignLyricsTranslation(primary, translation, toleranceMs)`: <!-- req:music-lyrics-depth-0009 -->
  side-by-side pairing — nearest timestamp within tolerance for
  synced pairs, index pairing for plain pairs, unpaired lines kept
  with a null partner, coverage counts.
- `romaniseLyrics(text)` + `lyricsScript(text)`: Cyrillic and Greek <!-- req:music-lyrics-depth-0010 -->
  transliteration tables, diacritic folding for Latin, script
  detection so the toggle only offers itself when it changes
  something; CJK stated as unchanged (no fake reading).
- `lyricsAvailability({synced, plain, embedded, sidecar})`: <!-- req:music-lyrics-depth-0011 -->
  track-list badge verdict (`synced` / `plain` / `none`) with the
  best source named.
- `shareLyricSnippet(lines, range, credit)`: selected lines as a <!-- req:music-lyrics-depth-0012 -->
  text card with title/artist credit and timestamp range; capped,
  empty selection rejected honestly.
- `serializeLyricsLrc(lines, metadata)` + <!-- req:music-lyrics-depth-0013 -->
  `planLyricsSave({target, lines, plain, trackFileName})`: editing
  save plan — sidecar `.lrc` file name + content, or embedded tag
  field + content, with validation (monotonic stamps, non-empty)
  and an undo note. Writing itself goes through the existing tag
  writer / file paths; the plan is the contract, never a silent
  write.

## Server <!-- req:music-lyrics-depth-0014 -->

`packages/server/src/music-lyrics-depth.ts` (auto-MCP): <!-- req:music-lyrics-depth-0015 -->
`music.parseLyrics` (enhanced parse of pasted/fetched text),
`music.embeddedLyrics` (extract from a tag record),
`music.sidecarLyrics` (validate + parse a sidecar file),
`music.alignLyricsTranslation` (side-by-side pairing),
`music.romaniseLyrics` (transliteration + script verdict),
`music.lyricsAvailability` (badge verdict for track rows),
`music.shareLyricSnippet` (snippet card text),
`music.planLyricsSave` (tag/sidecar save plan).

No schema change, no new dependency. <!-- req:music-lyrics-depth-0016 -->

## Honest limits <!-- req:music-lyrics-depth-0017 -->

Lyrics sources are embedded/sidecar first, then LRCLIB; Genius <!-- req:music-lyrics-depth-0018 -->
lyrics body is not fetched (terms). Romanisation covers Cyrillic,
Greek and Latin diacritic folding; CJK is stated as unchanged.

## Preserved contract detail (former plan: music-lyrics-depth.md; disposition: preserved) <!-- req:music-lyrics-depth-0019 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-lyrics-depth-0020 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for closing the Lyrics section of `.agents/requirements/music.md`. <!-- req:music-lyrics-depth-0021 -->
Existing foundations stay: LRCLIB synced/plain fetch with manual

`activeLyricIndex` in `plugins/music/functions/music-library.ts`), embedded-lyrics <!-- req:music-lyrics-depth-0022 -->
metadata field (slice 29).

### Engine — `plugins/music/functions/music-lyrics-depth.ts` (pure) <!-- req:music-lyrics-depth-0023 -->

  plain-text fallback lines, junk tolerated. Returns metadata, <!-- req:music-lyrics-depth-0024 -->
  timed lines with per-word timings, plain lines, `synced` /
  `wordSynced` flags.

- `romaniseLyrics(text)` + `lyricsScript(text)`: Cyrillic and <!-- req:music-lyrics-depth-0025 -->
  Greek transliteration tables, diacritic folding for Latin,
  script detection so the toggle only offers itself when it
  changes something; CJK stated as unchanged (no fake reading).

  `planLyricsSave({target, lines, plain, trackFileName})`:
  editing save plan — sidecar `.lrc` file name + content, or
  embedded tag field + content, with validation (monotonic
  stamps, non-empty) and an undo note. Writing itself goes
  through the existing tag writer / file paths; the plan is the
  contract, never a silent write.

### Server — `packages/server/src/music-lyrics-depth.ts` (auto-MCP) <!-- req:music-lyrics-depth-0026 -->

- `music.parseLyrics` — enhanced parse of pasted/fetched text. <!-- req:music-lyrics-depth-0027 -->
- `music.embeddedLyrics` — extract from a tag record. <!-- req:music-lyrics-depth-0028 -->
- `music.sidecarLyrics` — validate + parse a sidecar file. <!-- req:music-lyrics-depth-0029 -->
- `music.alignLyricsTranslation` — side-by-side pairing. <!-- req:music-lyrics-depth-0030 -->
- `music.romaniseLyrics` — transliteration + script verdict. <!-- req:music-lyrics-depth-0031 -->
- `music.lyricsAvailability` — badge verdict for track rows. <!-- req:music-lyrics-depth-0032 -->
- `music.shareLyricSnippet` — snippet card text. <!-- req:music-lyrics-depth-0033 -->
- `music.planLyricsSave` — tag/sidecar save plan. <!-- req:music-lyrics-depth-0034 -->

No schema change, no new dependency. Vocal reduction / stem <!-- req:music-lyrics-depth-0035 -->
separation and mini-player lyrics stay open (server model /
shell-level player decisions), stated not faked.
