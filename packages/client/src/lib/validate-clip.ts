import type { ClipRequest } from './video-more';

export function validateClip(request: ClipRequest): string | null {
  if (!Number.isFinite(request.startSec) || request.startSec < 0) return 'start must be ≥ 0';
  if (!Number.isFinite(request.endSec) || request.endSec <= request.startSec)
    return 'end must be after start';
  if (request.endSec - request.startSec > 120) return 'clips are capped at 120 seconds';
  if (request.width < 160 || request.width > 1920) return 'width must be 160–1920';
  if (request.fps < 1 || request.fps > 30) return 'fps must be 1–30';
  if (request.caption && request.caption.length > 120) return 'caption is capped at 120 chars';
  return null;
}
