# Video slice 22 — Disc Navigation Depth (§22 remainder)

Contract, built against `.agents/notes/requirements/video.md` §22 (DVD menus/titles/
chapters/angles/region and Blu-ray playlists/angles were the partial
remainder of slice 6). No new dependencies; no profile special cases.
All procedures auto-project as MCP tools. CSS/AACS/BD+/BD-J are never
circumvented or executed — navigation *data* (IFO/MPLS) is parsed and
reported, unencrypted streams play.

## Pure engine — `packages/client/src/lib/video-disc-navigation.ts`

Big-endian binary parsers, junk-tolerant (truncated/corrupt input
returns `null` or partial structures, never throws):

- `parseMpls(bytes)` — Blu-ray playlist: version, playback type
  (standard/random/shuffle), PlayItems in authored order (clip id,
  codec, connection condition, multi-angle flag + alternate angle clip
  ids, in/out times at 45 kHz → seconds, still mode), SubPaths
  (type, repeat, SubPlayItems with sync PlayItem + sync start), and
  Playlist Marks (entry/link-point, PlayItem index, timestamp,
  duration) as chapters. Total duration sums PlayItem out−in.
- `mplsPlaybackPlan(playlist, angle)` — ordered segments
  `{ clipFile, inSec, outSec, startSec }` for a 1-based angle: a
  multi-angle PlayItem resolves to that angle's clip (clamped to the
  angles present), other PlayItems keep their clip. This is the
  playlist playback order slice 6 lacked.
- `parseDvdVmgIfo(bytes)` — `VIDEO_TS.IFO`: region mask byte 0x23 →
  allowed regions (bit set = prohibited; `0x00` = region-free),
  title-set count, TT_SRPT titles (title type, angle count, chapter
  count, parental mask, VTS number, VTS_TTN).
- `parseDvdVtsIfo(bytes)` — `VTS_nn_0.IFO`: title-domain video
  attributes (MPEG version, NTSC/PAL, aspect), audio streams (coding
  mode, language, channels, sample rate, code extension), subpicture
  streams (language, code extension), VTS_PTT_SRPT chapters per title
  (PGC + program), VTS_PGCIT program chains (programs, cells with
  category block mode/type, BCD playback time, first/last sector,
  program map).
- `dvdTitlePlan(vmg, vtsByNumber, titleNumber, angle)` — resolves a
  disc title to its PGC, chapter start times (sum of selected-path
  cell times before each chapter's program; angle-block cells count
  once, for the selected angle), total duration, angle count, and
  the selected-angle cell sector ranges in playback order.
- `formatDiscTime(sec)` — `h:mm:ss` readout shared by panel/tests.

## Server — `packages/server/src/video-disc.ts` (extended)

`inspectDisc` enriches folder + ISO inspections server-side:

- Blu-ray: every `BDMV/PLAYLIST/*.mpls` is read (folder file or ISO
  extent, capped) and parsed; playlist titles become **playable** with
  duration, chapter marks, angle count and segment order attached;
  the longest playlist is the main feature when it beats the largest
  raw stream. Unparseable playlists stay listed, not playable, with
  the reason in the label detail.
- DVD: `VIDEO_TS.IFO` + each `VTS_nn_0.IFO` are read and parsed;
  titles gain duration, chapters with start times, angle count,
  audio/subpicture stream labels; the region readout becomes the
  real allowed-region list from the IFO mask. Menu status states the
  menu PGCs present; menu program execution remains a licensed
  navigation VM and is stated plainly.
- `discExtractTitle({ path, titleId, angle? })` — angle is 1-based,
  default 1. Blu-ray playlist: each plan segment is stream-copy
  trimmed (`-ss`/`-to`) to a temp segment, then concatenated in
  playlist order into the output MKV (audio/PGS streams preserved by
  stream copy where the container allows). DVD title with a PGC
  plan: the selected-angle cell sector ranges are assembled from the
  title VOB set in playback order into a temp VOB, then stream-copied
  to MKV — angle/branch selection is real, not a label. Titles
  without navigation data keep the slice-6 whole-file extraction.
  Output names include the angle when > 1 or the title is a playlist.
- New procedure `discNavigation({ path })` (host-gated, auto-MCP):
  the full parsed navigation model (playlists with segments/marks,
  DVD titles with chapters/angles/streams, region) for agents,
  without extracting anything.

`DiscTitle` gains optional `durationSec`, `angleCount`, `chapters`
(`{ index, startSec, label }`), `detail` (stream/segment readout).
Existing consumers ignore the new fields.

## Panel — `VideoDiscCaptureSection`

Title rows show duration, chapter count and angle count; multi-angle
titles get an angle picker (1..N) feeding `discExtractTitle`;
playlist titles are playable like streams; chapter marks list under
the selected title with start times; region readout shows the real
IFO regions. Existing capture surface unchanged.

## Verification

Unit tests `.dev/tests/unit/video-disc-navigation.test.ts`: hand-built
MPLS fixture (2 PlayItems, one multi-angle with 2 angles, subpath,
2 marks) parse + plan per angle + junk tolerance; hand-built VMG/VTS
IFO fixtures (region mask, TT_SRPT, PTT chapters, PGC with angle
block cells) parse + title plan chapter times/angle cell selection +
BCD time. Smoke additions in `.dev/scripts/video-smoke.ts`: build a
folder Blu-ray structure with generated M2TS clips + MPLS referencing
them out of file order, inspect (playlist playable, order/duration/
chapters), extract the playlist and probe the output duration;
build a DVD folder with generated VOB + IFO fixtures, inspect
(region/chapters/angles), extract angle 2.

Status: built slice 22 (2026-12-27), parity 234 → 235 checked.
