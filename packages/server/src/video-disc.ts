/**
 * Video slice 6 (.agents/requirements/video-player.md §9.6): disc + capture.
 * Discs are inspected server-side (folder structures and ISO9660/Joliet
 * images parsed directly — no mounting, no root), titles extract to
 * one playable file via stream copy, audio-CD CUE images split to FLAC
 * with freedb lookup. Capture: server devices (V4L2/ALSA/x11grab,
 * AVFoundation, gdigrab/dshow) stream live HLS and remux to a file on
 * stop; browser camera/screen/mic capture uploads its recording for
 * server-side storage. CSS/AACS/BD+ are reported, never circumvented.
 * All procedures auto-project as MCP tools; host-gated throughout.
 */

/** One function per file under ./video-disc/; this entry re-exports the surface. */
export { discNavigationModel } from './video-disc/disc-navigation-model';
export { extractDiscTitle } from './video-disc/extract-disc-title';
export { handleCaptureRequest } from './video-disc/handle-capture-request';
export { inspectDisc } from './video-disc/inspect-disc';
export { startCapture } from './video-disc/start-capture';
export { videoDiscProcedures } from './video-disc/video-disc-procedures';
