import type { CaptureSession } from './video-disc-procedures';

export const publicCapture = (c: CaptureSession) => ({
  id: c.id,
  kind: c.kind,
  device: c.device,
  startedAt: c.startedAt,
  state: c.state,
  error: c.error,
  playlistUrl: `/api/video/capture/${c.id}/index.m3u8`,
});
