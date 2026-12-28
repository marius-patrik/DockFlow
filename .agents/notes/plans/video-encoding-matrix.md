# Video encoding / muxing matrix (parity §35, slice 32)

Contract: pure engine `src/lib/video-encoding.ts`, convert argv in
`src/lib/video-convert.ts`, server `src/server/video-convert.ts`
(auto-MCP `video.encodingCatalogue`, `video.jobRetry`), advanced
controls in the convert dialog (`VideoConvertSection`).

- Catalogue as data: every §35 muxer (MP4, MKV, WebM, MPEG-TS,
  MPEG-PS, Ogg, AVI, FLV, WAV, raw elementary) and video encoder
  (x264, x265, SVT-AV1, VP9, VP8, MPEG-4, MPEG-2, MJPEG, ProRes)
  with ffmpeg name, presets, tunes, profiles and rate-control modes.
- Advanced convert options: rate control CRF / ABR / CBR with
  maxrate + bufsize caps, GOP keyframe interval, B-frames,
  preset/tune, encoder profile/level, fragmented MP4 output.
  Validation is shared client/server; invalid combinations state
  why instead of failing inside ffmpeg.
- Raw elementary output (`.h264`) carries video only: no audio,
  subtitles or metadata mapping.
- Failed convert jobs keep their ffmpeg log tail and retry in one
  click with the identical typed request (new job, fresh output
  name); the job list shows the tail.
- No new dependencies, no profile special cases.
