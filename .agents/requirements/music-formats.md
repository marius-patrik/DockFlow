# Music formats & codecs (slice 28) <!-- req:music-formats-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-formats-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Formats & codecs (measured 17/
 at conversion).

## Engine <!-- req:music-formats-0003 -->

Pure engine `packages/client/src/lib/music-formats.ts`: <!-- req:music-formats-0004 -->

- `AUDIO_FORMATS`: catalogue as data. Each entry: id, label, <!-- req:music-formats-0005 -->
  extensions, MIME type, ffprobe codec names, lossless flag, and
  playback route — `native` (browser plays the stored file),
  `transcode` (server ffmpeg renders a playable copy), `render`
  (server synth/render: MIDI, tracker modules), or `status`
  (honest not-yet: TAK/TTA decode depends on the ffmpeg build).
- `classifyAudioFormat({ format, fileName, codec })`: resolves a <!-- req:music-formats-0006 -->
  stored track to a catalogue entry from any of the three signals
  (ffprobe codec wins, then extension, then stored format string);
  junk in, `null` out.
- `qualityBadge({ formatId, bitDepth, sampleRateHz, bitrateKbps })`: <!-- req:music-formats-0007 -->
  `hi-res-lossless` (lossless and >16-bit or >48 kHz), `lossless`,
  `lossy`, or `unknown`, with a display label (e.g.
  `Hi-Res Lossless 24-bit/192 kHz`, `FLAC`, `MP3 320 kbps`).
- `TRANSCODE_PROFILES`: `original` plus Opus/AAC/MP3 at <!-- req:music-formats-0008 -->
  320/256/192/128/96 kbps (16 profiles). `transcodePlan(profileId,
  source)` gives the ffmpeg codec args, extension, MIME type,
  estimated bytes for a duration, and a warning when the target
  bitrate exceeds a lossy source (never silently "upgrades"
  quality).
- `adaptiveProfile({ effectiveType, saveData, downlinkMbps, <!-- req:music-formats-0009 -->
  preferred })`: network-aware profile choice — save-data or 2g →
  Opus 96, 3g/slow downlink → Opus 128/192, otherwise the preferred
  profile. Deterministic, no I/O.
- `parseCueSheet(text)`: CUE sheet → album/performer/file plus <!-- req:music-formats-0010 -->
  virtual tracks with `INDEX 01` start times (mm:ss:frames at
  75 fps), end times from the next track, pregap (`INDEX 00`)
  honoured as the previous track's end boundary.
- `normaliseChapters(raw)`: ffprobe chapter list → sorted <!-- req:music-formats-0011 -->
  `{ title, startMs, endMs }`, junk dropped.
- `channelLayout(channels)`: mono/stereo/5.1/7.1 naming and whether <!-- req:music-formats-0012 -->
  a stereo downmix applies for browser playback.

## Server <!-- req:music-formats-0013 -->

`packages/server/src/music-formats.ts` (auto-MCP): <!-- req:music-formats-0014 -->

- `music.formatCatalogue` — catalogue + transcode profiles. <!-- req:music-formats-0015 -->
- `music.trackFormatInfo({ trackId })` — owned track only; when the <!-- req:music-formats-0016 -->
  track is server-resident, ffprobe reads codec/container/bitrate/
  sample rate/channels/bit depth/chapters from the real file;
  otherwise the stored format string is classified. Returns badge,
  route, chapters, and per-profile download URLs.
- `music.parseCueSheet({ text })` — virtual-track plan for a CUE <!-- req:music-formats-0017 -->
  album (bounded input).
- `music.adaptiveProfile({...})` — the pure decision, for agents. <!-- req:music-formats-0018 -->

Download in chosen format/quality: the stream endpoint takes <!-- req:music-formats-0019 -->
`?profile=<id>` (renders once into the transcode cache via ffmpeg,
then serves with Range) and `&download=1` for an attachment
filename. `?quality=` tiers keep working. The stream endpoint
auto-transcodes non-native formats (WMA/APE/DSD/ALAC/AIFF/
Musepack/WavPack/TTA) to Opus 256 and refuses render/status formats
plainly.

## Panel <!-- req:music-formats-0020 -->

Customisable **Formats** sidebar section (`music-formats-view.tsx`): <!-- req:music-formats-0021 -->
format catalogue with route + lossless badges, transcode profile
picker with adaptive-quality readout from `navigator.connection`,
current-track format info (codec, bitrate, sample rate, channels,
badge, chapters) and per-profile download links. EN/CS/SK strings.

## Honest limits <!-- req:music-formats-0022 -->

MIDI/tracker rendering and TAK/TTA decode are catalogue `render`/ <!-- req:music-formats-0023 -->
`status` entries: they depend on a synth/decoder dependency choice
and on the ffmpeg build, and are refused plainly rather than faked.
Multichannel passthrough depends on the output device; the downmix
decision is explicit data.

## Preserved contract detail (former plan: music-formats.md; disposition: preserved) <!-- req:music-formats-0024 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-formats-0025 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for the Formats & codecs parity section <!-- req:music-formats-0026 -->
(`.agents/requirements/music.md`), previously 0 checked despite playback and
quality transcodes existing since slices 1/19.

### Pure engine — `plugins/music/functions/music-formats.ts` <!-- req:music-formats-0027 -->

  `lossy`, or `unknown`, with a display label <!-- req:music-formats-0028 -->
  (e.g. `Hi-Res Lossless 24-bit/192 kHz`, `FLAC`, `MP3 320 kbps`).

  320/256/192/128/96 kbps. `transcodePlan(profileId, source)` gives <!-- req:music-formats-0029 -->
  the ffmpeg codec args, extension, MIME type, estimated bytes for a
  duration, and a warning when the target bitrate exceeds a lossy
  source (never silently "upgrades" quality).

### Server — `packages/server/src/music-formats.ts` (auto-MCP) <!-- req:music-formats-0030 -->

Download in chosen format/quality: the existing stream endpoint <!-- req:music-formats-0031 -->
gains `?profile=<id>` (renders once into the transcode cache via
ffmpeg, then serves with Range) and `&download=1` for an attachment
filename. `?quality=` tiers from slice 19 keep working.

New customisable **Formats** sidebar section <!-- req:music-formats-0032 -->
(`music-formats-view.tsx`): format catalogue with route + lossless
badges, transcode profile picker with adaptive-quality readout from
`navigator.connection`, current-track format info (codec, bitrate,
sample rate, channels, badge, chapters) and per-profile download
links. EN/CS/SK strings.

`status` entries until a synth/decoder dependency is chosen with <!-- req:music-formats-0033 -->
the maintainer; CUE virtual tracks are a parsed plan (import wiring is the
follow-up); multichannel passthrough depends on the output device —
the downmix decision is explicit data.
