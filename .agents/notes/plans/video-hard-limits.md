# Video hard limits stated in-app (parity §30, slice 27)

Status: built, merge-pending (stacked on slice 26) (2026-12-27). No new dependencies.

## Contract

- `src/lib/video-hard-limits.ts` (pure): `VIDEO_HARD_LIMITS` catalogue —
  one entry per §30 box (DRM/EME, Dolby Vision/Atmos/DTS:X, BD-J/AACS,
  DVD CSS/region, hardware decode/encode, bitstream passthrough, codec
  patents, capture/disc access), each with `status`
  (`supported|partial|unavailable|platform-dependent`), plain-language
  `statement`, `web` vs `tauri` behaviour and `workaround` where one
  exists. `assessHardLimits(probe)` folds a client capability probe
  (EME key systems present, hardware-decode verdicts per codec,
  passthrough support, shell kind) into per-entry live verdicts —
  unknown probe fields stay `unknown`, never guessed.
- Server `src/server/video-hard-limits.ts` (auto-MCP):
  `video.hardLimitsCatalogue`, `video.hardLimitsAssess` (probe in,
  verdicts out; junk-tolerant zod).
- Panel: **Hard limits** sidebar section — runs the live client probe
  (`navigator.requestMediaKeySystemAccess` for Widevine/FairPlay/
  PlayReady, `navigator.mediaCapabilities.decodingInfo` for
  H.264/HEVC/AV1 hardware decode, all guarded), shows each limit with
  its live verdict + workaround. EN/CS/SK `video.hardLimits.*`.
- Parity §30 boxes flip only where the statement is shown in-app with
  the live verdict; proprietary decode itself stays unavailable and is
  stated as such (that is the box: status, not silent gap).
