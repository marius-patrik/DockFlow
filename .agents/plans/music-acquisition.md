# Music acquisition depth (slice 45)

Form follows function. Catalogue search & acquisition section, stacked
on slice 44 (PR #134, residency depth).

- `plugins/music/functions/music-acquisition.ts` pure engine: paste-link classification
  (magnet info-hash, YouTube video/playlist, Jamendo/Internet
  Archive/Audius, direct HTTP audio; junk rejected with reason),
  rights-attestation gate (free providers pass with licence display,
  everything else needs own-work/free-licence/purchased/public-domain),
  archive safety (path traversal, executables/no-exec, zip-bomb ratio,
  size/file caps), quota check, dedupe decision (hash then fingerprint;
  skip/replace/add-copy), import-target resolution (client folder
  queued while device offline), job state machine
  (queued→downloading→quarantine→probing→matching→enriching→
  importing→done, fail/retry/cancel/pause/resume, seeding always off),
  album-set per-track matching, YouTube candidate scoring
  (official/duration ranked, live/cover/karaoke penalised, low
  confidence = confirm), YouTube embed location, free-provider
  licence display.
- Wired into the real pipeline: `acquire()` runs the safety gate over
  quarantine staging before import and skips identical content hashes
  already in the library (existing track returned). Existing download
  routes unchanged: yt-dlp bestaudio (200M cap), aria2 magnet
  `--seed-time=0`, direct HTTP via shared upstream fetch with cap;
  attestation literal already required by `acquireFromLink`;
  acquisition history rows already recorded.
- Procedures (auto-MCP): `acquisitionPlan`, `acquisitionYoutubeMatch`,
  `acquisitionLicence`.
- Honest opens: job retry/cancel/resume against live downloads,
  free-provider stream/download surfaces, album-set import UI,
  client-folder import execution, YouTube candidate fetching.
