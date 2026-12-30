import type { ProbeCacheStamp } from './video-pipeline';

export function probeCacheFresh(cached: ProbeCacheStamp, current: ProbeCacheStamp): boolean {
  return (
    cached.path === current.path &&
    cached.sizeBytes === current.sizeBytes &&
    Math.round(cached.mtimeMs) === Math.round(current.mtimeMs)
  );
}
