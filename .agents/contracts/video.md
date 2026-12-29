# Video — panel contract

Status: partial (PRD §5.20). Panel id `video`, component
`src/panels/VideoPanel.tsx`. VLC parity 382/474 in
[`../requirements/video.md`](../requirements/video.md); parity work
is deferred behind the client-working freeze.

## Purpose

A VLC-parity video player in the Dockflow shell: library, playback,
conversion and streaming for the user's own media, for anyone, with
probing and transcoding on the server.

## Behaviour

- Shaka Player (HLS/DASH/DRM) with libass ASS subtitles and WebVTT
  tracks, transport overlay, picture-in-picture, fullscreen and rate
  control; chapters with navigation and manual skip markers.
- The server probes media and chooses direct stream, remux, audio
  transcode or full transcode from client capabilities, with an HLS
  segment cache and subtitle conversion/extraction.
- Library and playlists, convert/record/stream, network relay, disc
  playback (DVD/Blu-ray/VCD/audio-CD and ISO images), capture,
  UPnP/DLNA cast and media server.
- Interface customisation, VLC hotkeys, privacy and safety controls,
  effects and filters, an encoding matrix.
- Hard limits (DRM/EME, proprietary audio formats, disc protection)
  are stated in the product with live client probe verdicts and
  workarounds.
- Tools live in the global toolbar, menus, keybindings and omnibar
  contributions; the panel body stays content-focused.

## API / data

- tRPC router `video` (`src/server/video.ts` plus the
  `src/server/video-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.
- Per-account Postgres tables: `video_library_items`,
  `video_playlists`, `video_playlist_items`, `video_bookmarks`
  (`src/db/tables/video-*.ts`), with localStorage mirrors.
- Probing, remux/transcode, subtitle extraction and the HLS segment
  cache run server-side; the client reports capabilities and plays
  the chosen stream. Per-user subtitle-service keys belong in the
  Keychain; `.env` holds server secrets only.

## Configuration

- `settings.yaml` Video section (`video.*` keys): player preferences
  across the VLC parity areas; a profile `video.json` layer can set
  the same keys.
- Shell-wide keys apply like every other panel. Every key has a live
  consumer; a setting that changes nothing is a bug.

## Invariants

- The playback route (direct/remux/transcode) follows the probe and
  the client's stated capabilities, and the panel shows which route
  is playing.
- Privacy and safety controls gate history, network and sharing
  surfaces; media data stays per account.
- Hard limits explain the mechanism and the workaround where the
  user meets them.
- A parity box flips only on end-to-end verification; human and
  agent paths share procedures and gates.

## Verification

- `.dev/scripts/video-smoke.ts` exercises procedures, probing and MCP
  projection; unit tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console.
- UI changes carry screenshots; behaviour changes flip the matching
  requirements box in the same change.

## Links

- PRD §5.20: [`../PRD.md`](../PRD.md)
- Requirements: [`../requirements/video.md`](../requirements/video.md)
- Plan: [`../notes/plans/video-player.md`](../notes/plans/video-player.md)
  (slice plans alongside it: `video-cast-dlna.md`,
  `video-disc-navigation.md`, `video-extensions-control.md`,
  `video-sout-watch.md`)
- Decisions: [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md),
  [`../decisions/0017-server-processing-client-frontend.md`](../decisions/0017-server-processing-client-frontend.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)
