import type { ResolutionBucket } from './video-metadata';

export function resolutionBucket(height: number | null): ResolutionBucket {
  if (!height) return 'unknown';
  if (height >= 1800) return 'uhd';
  if (height >= 900) return 'full-hd';
  if (height >= 600) return 'hd';
  return 'sd';
}
