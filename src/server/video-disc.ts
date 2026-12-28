/**
 * Video slice 6 (docs/plans/video-player.md §9.6): disc + capture.
 * Discs are inspected server-side (folder structures and ISO9660/Joliet
 * images parsed directly — no mounting, no root), titles extract to
 * one playable file via stream copy, audio-CD CUE images split to FLAC
 * with freedb lookup. Capture: server devices (V4L2/ALSA/x11grab,
 * AVFoundation, gdigrab/dshow) stream live HLS and remux to a file on
 * stop; browser camera/screen/mic capture uploads its recording for
 * server-side storage. CSS/AACS/BD+ are reported, never circumvented.
 * All procedures auto-project as MCP tools; host-gated throughout.
 */

/** Split into declaration parts under ./video-disc/ so no single file is a god-file. */
export { inspectDisc, discNavigationModel } from './video-disc/part-01';
export {
  extractDiscTitle,
  startCapture,
  stopCapture,
  handleCaptureRequest,
  videoDiscProcedures,
} from './video-disc/part-02';
