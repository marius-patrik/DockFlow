# Music acquisition depth (slice 45) <!-- req:music-acquisition-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-acquisition-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Catalogue search & acquisition (measured
10/21 checked, 11 open at conversion). The umbrella acquisition
contract is [music-app.md](music-app.md) §6.1; catalogue depth is
[music-catalogue-depth.md](music-catalogue-depth.md) and free-provider
sources are [music-remote-sources.md](music-remote-sources.md).

## Contract <!-- req:music-acquisition-0003 -->

Pure engine `packages/client/src/lib/music-acquisition.ts`: <!-- req:music-acquisition-0004 -->

- Paste-link classification: magnet info-hash, YouTube <!-- req:music-acquisition-0005 -->
  video/playlist, Jamendo/Internet Archive/Audius, direct HTTP
  audio; junk is rejected with a reason.
- Rights-attestation gate: free providers pass with licence display; <!-- req:music-acquisition-0006 -->
  everything else needs an attestation of own-work, free-licence,
  purchased, or public-domain. The attestation literal is required by
  `acquireFromLink` and recorded on the acquisition history row.
- Archive safety: path traversal, executables/no-exec, zip-bomb <!-- req:music-acquisition-0007 -->
  ratio, and size/file caps are checked before import.
- Quota check and dedupe decision (content hash, then fingerprint; <!-- req:music-acquisition-0008 -->
  skip / replace / add-copy).
- Import-target resolution: a client-folder target queues while the <!-- req:music-acquisition-0009 -->
  device is offline.
- Job state machine: <!-- req:music-acquisition-0010 -->
  queued → downloading → quarantine → probing → matching →
  enriching → importing → done, with fail/retry/cancel/pause/resume
  states. Seeding is always off.
- Album-set per-track matching. <!-- req:music-acquisition-0011 -->
- YouTube candidate scoring: official channel and duration rank up; <!-- req:music-acquisition-0012 -->
  live/cover/karaoke are penalised; low confidence requires user
  confirmation. YouTube embed location resolution.
- Free-provider licence display. <!-- req:music-acquisition-0013 -->

Wiring: `acquire()` runs the safety gate over quarantine staging <!-- req:music-acquisition-0014 -->
before import and skips identical content hashes already in the
library, returning the existing track. Download routes: yt-dlp
bestaudio (200M cap), aria2 magnet with `--seed-time=0`, direct HTTP
through the shared upstream fetch with cap.

Procedures (auto-MCP, `packages/server/src/music/acquisition-procedures.ts`): <!-- req:music-acquisition-0015 -->
`music.acquisitionPlan`, `music.acquisitionYoutubeMatch`,
`music.acquisitionLicence`.

## Honest limits <!-- req:music-acquisition-0016 -->

Acquisition is user-initiated per item behind the rights attestation; <!-- req:music-acquisition-0017 -->
there is no bundled piracy index or search, and no DRM circumvention.
Downloading from YouTube and torrenting copyrighted music can breach
platform terms and copyright law depending on content and
jurisdiction: Dockflow ships the neutral tool, provides no
infringing index, and the user is responsible for acquiring only
content they have rights to. Free/CC provider downloads carry their
licence into the track record. Official YouTube embed playback is
the default YouTube path; download is the explicit user-initiated
exception.
