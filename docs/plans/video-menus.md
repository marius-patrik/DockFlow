# Video menus (parity §33, slice 30)

Contract: pure engine `src/lib/video-menus.ts`, server
`src/server/video-menus.ts` (auto-MCP `video.menus*`), sidebar
`VideoMenusSection`.

- VLC menu tree as data: Media, Playback, Audio, Video, Subtitle,
  Tools, View, Help. Every item names its sidebar section, its
  omnibar/hotkey command id (rebindable where a hotkey exists) and
  its MCP procedure where one exists — one catalogue, three surfaces.
- Live state: items declare requirements (media loaded, playing,
  audio/subtitle/video track, queue, disc, network stream); the
  evaluator returns enabled or a plain disabled reason, never a
  silent dead item.
- No new dependencies, no profile special cases.
