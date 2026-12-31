# Music acquisition depth (slice 45)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in the owning checklist
[music.md](music.md) §Catalogue search & acquisition (measured
10/21 checked, 11 open at conversion). The umbrella acquisition
contract is [music-app.md](music-app.md) §6.1; catalogue depth is
[music-catalogue-depth.md](music-catalogue-depth.md) and free-provider
sources are [music-remote-sources.md](music-remote-sources.md).

## Contract

Pure engine `packages/client/src/lib/music-acquisition.ts`:

- Paste-link classification: magnet info-hash, YouTube
  video/playlist, Jamendo/Internet Archive/Audius, direct HTTP
  audio; junk is rejected with a reason.
- Rights-attestation gate: free providers pass with licence display;
  everything else needs an attestation of own-work, free-licence,
  purchased, or public-domain. The attestation literal is required by
  `acquireFromLink` and recorded on the acquisition history row.
- Archive safety: path traversal, executables/no-exec, zip-bomb
  ratio, and size/file caps are checked before import.
- Quota check and dedupe decision (content hash, then fingerprint;
  skip / replace / add-copy).
- Import-target resolution: a client-folder target queues while the
  device is offline.
- Job state machine:
  queued → downloading → quarantine → probing → matching →
  enriching → importing → done, with fail/retry/cancel/pause/resume
  states. Seeding is always off.
- Album-set per-track matching.
- YouTube candidate scoring: official channel and duration rank up;
  live/cover/karaoke are penalised; low confidence requires user
  confirmation. YouTube embed location resolution.
- Free-provider licence display.

Wiring: `acquire()` runs the safety gate over quarantine staging
before import and skips identical content hashes already in the
library, returning the existing track. Download routes: yt-dlp
bestaudio (200M cap), aria2 magnet with `--seed-time=0`, direct HTTP
through the shared upstream fetch with cap.

Procedures (auto-MCP, `packages/server/src/music/acquisition-procedures.ts`):
`music.acquisitionPlan`, `music.acquisitionYoutubeMatch`,
`music.acquisitionLicence`.

## Honest limits

Acquisition is user-initiated per item behind the rights attestation;
there is no bundled piracy index or search, and no DRM circumvention.
Downloading from YouTube and torrenting copyrighted music can breach
platform terms and copyright law depending on content and
jurisdiction: Dockflow ships the neutral tool, provides no
infringing index, and the user is responsible for acquiring only
content they have rights to. Free/CC provider downloads carry their
licence into the track record. Official YouTube embed playback is
the default YouTube path; download is the explicit user-initiated
exception.
